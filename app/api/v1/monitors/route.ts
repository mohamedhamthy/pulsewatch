import { apiAuthError, apiError, apiSuccess } from "@/lib/api-response";
import { encryptMonitorHeaders } from "@/lib/monitor-crypto";
import { monitorDto } from "@/lib/monitor-dto";
import { requireDefaultTeamAccess } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { validateMonitorTarget, MonitorTargetError } from "@/lib/monitor-security";
import { consumeRateLimit } from "@/lib/rate-limit";
import { monitorInputSchema, monitorListQuerySchema } from "@/lib/validation/monitor";

export async function GET(request: Request) {
  const access = await requireDefaultTeamAccess();
  if (!access.ok) return apiAuthError(access.reason);

  const url = new URL(request.url);
  const parsed = monitorListQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return apiError(400, "INVALID_QUERY", "The monitor list query is invalid.");
  const { page, pageSize, search, status, type, sortBy, sortOrder } = parsed.data;
  const where = {
    teamId: access.membership.teamId,
    ...(status ? { status } : {}),
    ...(type ? { type } : {}),
    ...(search ? { OR: [{ name: { contains: search, mode: "insensitive" as const } }, { url: { contains: search, mode: "insensitive" as const } }] } : {}),
  };

  const [records, total] = await prisma.$transaction([
    prisma.monitor.findMany({
      where,
      orderBy: { [sortBy]: sortOrder },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        checks: {
          where: { checkedAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
          orderBy: { checkedAt: "desc" },
          take: 100,
          select: { success: true, responseTimeMs: true },
        },
      },
    }),
    prisma.monitor.count({ where }),
  ]);
  return apiSuccess(records.map(monitorDto), 200, {
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
  });
}

export async function POST(request: Request) {
  const access = await requireDefaultTeamAccess(["Owner", "Admin", "Member"]);
  if (!access.ok) return apiAuthError(access.reason);
  const limited = await consumeRateLimit("monitor-create", access.user.id, 30, 60 * 60 * 1000);
  if (!limited.allowed) return apiError(429, "RATE_LIMITED", "Too many monitors have been created. Try again later.");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
  const parsed = monitorInputSchema.safeParse(body);
  if (!parsed.success) return apiError(422, "VALIDATION_ERROR", "Monitor configuration is invalid.");
  try {
    await validateMonitorTarget(parsed.data.url);
  } catch (error) {
    if (error instanceof MonitorTargetError) return apiError(422, error.code, error.message);
    throw error;
  }

  const created = await prisma.$transaction(async (tx) => {
    const monitor = await tx.monitor.create({
      data: {
        teamId: access.membership.teamId,
        name: parsed.data.name,
        url: parsed.data.url,
        method: parsed.data.method,
        type: parsed.data.type,
        intervalSeconds: parsed.data.intervalSeconds,
        timeoutMs: parsed.data.timeoutMs,
        failureThreshold: parsed.data.failureThreshold,
        expectedStatusCodes: parsed.data.expectedStatusCodes,
        headersEncrypted: encryptMonitorHeaders(parsed.data.headers),
      },
      include: { checks: { select: { success: true, responseTimeMs: true } } },
    });
    await tx.auditLog.create({
      data: { teamId: access.membership.teamId, actorId: access.user.id, action: "monitor.created", targetType: "Monitor", targetId: monitor.id },
    });
    return monitor;
  });
  return apiSuccess(monitorDto(created), 201);
}
