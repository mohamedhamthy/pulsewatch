import { apiAuthError, apiError, apiSuccess } from "@/lib/api-response";
import { encryptMonitorHeaders } from "@/lib/monitor-crypto";
import { monitorDto } from "@/lib/monitor-dto";
import { requireDefaultTeamAccess } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { MonitorTargetError, validateMonitorTarget } from "@/lib/monitor-security";
import { monitorPatchSchema } from "@/lib/validation/monitor";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteParams) {
  const access = await requireDefaultTeamAccess();
  if (!access.ok) return apiAuthError(access.reason);
  const { id } = await params;
  const monitor = await prisma.monitor.findFirst({
    where: { id, teamId: access.membership.teamId },
    include: {
      checks: { orderBy: { checkedAt: "desc" }, take: 100 },
      incidents: { orderBy: { startedAt: "desc" }, take: 20, select: { id: true, title: true, status: true, severity: true, startedAt: true, resolvedAt: true } },
    },
  });
  if (!monitor) return apiError(404, "NOT_FOUND", "Monitor not found.");
  const dto = monitorDto(monitor);
  return apiSuccess({
    ...dto,
    checks: monitor.checks.map((check) => ({
      id: check.id,
      checkedAt: check.checkedAt,
      success: check.success,
      statusCode: check.statusCode,
      responseTimeMs: check.responseTimeMs,
      errorCode: check.errorCode,
      errorDetails: check.errorDetails,
    })),
    incidents: monitor.incidents,
  });
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const access = await requireDefaultTeamAccess(["Owner", "Admin", "Member"]);
  if (!access.ok) return apiAuthError(access.reason);
  const { id } = await params;
  const existing = await prisma.monitor.findFirst({ where: { id, teamId: access.membership.teamId } });
  if (!existing) return apiError(404, "NOT_FOUND", "Monitor not found.");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
  const parsed = monitorPatchSchema.safeParse(body);
  if (!parsed.success) return apiError(422, "VALIDATION_ERROR", "Monitor configuration is invalid.");
  if (parsed.data.url) {
    try {
      await validateMonitorTarget(parsed.data.url);
    } catch (error) {
      if (error instanceof MonitorTargetError) return apiError(422, error.code, error.message);
      throw error;
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const monitor = await tx.monitor.update({
      where: { id },
      data: {
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.url !== undefined ? { url: parsed.data.url } : {}),
        ...(parsed.data.method !== undefined ? { method: parsed.data.method } : {}),
        ...(parsed.data.type !== undefined ? { type: parsed.data.type } : {}),
        ...(parsed.data.intervalSeconds !== undefined ? { intervalSeconds: parsed.data.intervalSeconds } : {}),
        ...(parsed.data.timeoutMs !== undefined ? { timeoutMs: parsed.data.timeoutMs } : {}),
        ...(parsed.data.failureThreshold !== undefined ? { failureThreshold: parsed.data.failureThreshold } : {}),
        ...(parsed.data.expectedStatusCodes !== undefined ? { expectedStatusCodes: parsed.data.expectedStatusCodes } : {}),
        ...(parsed.data.headers !== undefined ? { headersEncrypted: encryptMonitorHeaders(parsed.data.headers) } : {}),
      },
      include: { checks: { select: { success: true, responseTimeMs: true } } },
    });
    await tx.auditLog.create({
      data: { teamId: access.membership.teamId, actorId: access.user.id, action: "monitor.updated", targetType: "Monitor", targetId: id },
    });
    return monitor;
  });
  return apiSuccess(monitorDto(updated));
}

export async function DELETE(_request: Request, { params }: RouteParams) {
  const access = await requireDefaultTeamAccess(["Owner", "Admin"]);
  if (!access.ok) return apiAuthError(access.reason);
  const { id } = await params;
  const existing = await prisma.monitor.findFirst({
    where: { id, teamId: access.membership.teamId },
    select: { id: true },
  });
  if (!existing) return apiError(404, "NOT_FOUND", "Monitor not found.");
  await prisma.$transaction([
    prisma.auditLog.create({
      data: { teamId: access.membership.teamId, actorId: access.user.id, action: "monitor.deleted", targetType: "Monitor", targetId: id },
    }),
    prisma.monitor.delete({ where: { id } }),
  ]);
  return Response.json({ data: { id } }, { status: 200 });
}
