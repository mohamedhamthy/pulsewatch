import { Prisma } from "@prisma/client";
import { apiAuthError, apiError, apiSuccess } from "@/lib/api-response";
import { requireDefaultTeamAccess } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { statusPageInputSchema } from "@/lib/validation/status-page";

const pageSelect = {
  id: true,
  name: true,
  description: true,
  slug: true,
  isPublic: true,
  brandName: true,
  brandColor: true,
  createdAt: true,
  updatedAt: true,
  monitors: {
    orderBy: { position: "asc" as const },
    select: { monitorId: true, monitor: { select: { id: true, name: true, status: true } } },
  },
};

function isUniqueConstraintError(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function GET() {
  const access = await requireDefaultTeamAccess();
  if (!access.ok) return apiAuthError(access.reason);
  const [pages, monitors] = await prisma.$transaction([
    prisma.statusPage.findMany({
      where: { teamId: access.membership.teamId },
      orderBy: { updatedAt: "desc" },
      select: pageSelect,
    }),
    prisma.monitor.findMany({
      where: { teamId: access.membership.teamId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, status: true },
    }),
  ]);
  return apiSuccess({ pages, monitors });
}

export async function POST(request: Request) {
  const access = await requireDefaultTeamAccess(["Owner", "Admin", "Member"]);
  if (!access.ok) return apiAuthError(access.reason);
  const limited = await consumeRateLimit("status-page-create", access.user.id, 30, 60 * 60 * 1000);
  if (!limited.allowed) return apiError(429, "RATE_LIMITED", "Too many status pages have been created. Try again later.");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
  const parsed = statusPageInputSchema.safeParse(body);
  if (!parsed.success) return apiError(422, "VALIDATION_ERROR", "Status page configuration is invalid.");

  const monitorCount = parsed.data.monitorIds.length
    ? await prisma.monitor.count({
      where: { id: { in: parsed.data.monitorIds }, teamId: access.membership.teamId },
    })
    : 0;
  if (monitorCount !== parsed.data.monitorIds.length) return apiError(422, "INVALID_MONITORS", "Every selected monitor must belong to this workspace.");

  try {
    const page = await prisma.$transaction(async (tx) => {
      const created = await tx.statusPage.create({
        data: {
          teamId: access.membership.teamId,
          createdById: access.user.id,
          name: parsed.data.name,
          slug: parsed.data.slug,
          description: parsed.data.description || null,
          isPublic: parsed.data.isPublic,
          brandName: parsed.data.brandName || null,
          brandColor: parsed.data.brandColor,
          monitors: { create: parsed.data.monitorIds.map((monitorId, position) => ({ monitorId, position })) },
        },
        select: pageSelect,
      });
      await tx.auditLog.create({
        data: {
          teamId: access.membership.teamId,
          actorId: access.user.id,
          action: "status_page.created",
          targetType: "StatusPage",
          targetId: created.id,
          metadata: { isPublic: created.isPublic },
        },
      });
      return created;
    });
    return apiSuccess(page, 201);
  } catch (error) {
    if (isUniqueConstraintError(error)) return apiError(409, "SLUG_TAKEN", "That status page slug is already in use.");
    throw error;
  }
}
