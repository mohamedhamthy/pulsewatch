import { Prisma } from "@prisma/client";
import { apiAuthError, apiError, apiSuccess } from "@/lib/api-response";
import { requireDefaultTeamAccess } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { statusPagePatchSchema } from "@/lib/validation/status-page";

type RouteParams = { params: Promise<{ id: string }> };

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

export async function GET(_request: Request, { params }: RouteParams) {
  const access = await requireDefaultTeamAccess();
  if (!access.ok) return apiAuthError(access.reason);
  const { id } = await params;
  const page = await prisma.statusPage.findFirst({
    where: { id, teamId: access.membership.teamId },
    select: pageSelect,
  });
  return page ? apiSuccess(page) : apiError(404, "NOT_FOUND", "Status page not found.");
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const access = await requireDefaultTeamAccess(["Owner", "Admin", "Member"]);
  if (!access.ok) return apiAuthError(access.reason);
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
  const parsed = statusPagePatchSchema.safeParse(body);
  if (!parsed.success) return apiError(422, "VALIDATION_ERROR", "Status page configuration is invalid.");

  const existing = await prisma.statusPage.findFirst({
    where: { id, teamId: access.membership.teamId },
    select: { id: true },
  });
  if (!existing) return apiError(404, "NOT_FOUND", "Status page not found.");

  if (parsed.data.monitorIds) {
    const monitorCount = parsed.data.monitorIds.length
      ? await prisma.monitor.count({
        where: { id: { in: parsed.data.monitorIds }, teamId: access.membership.teamId },
      })
      : 0;
    if (monitorCount !== parsed.data.monitorIds.length) return apiError(422, "INVALID_MONITORS", "Every selected monitor must belong to this workspace.");
  }

  try {
    const page = await prisma.$transaction(async (tx) => {
      const updated = await tx.statusPage.update({
        where: { id },
        data: {
          ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
          ...(parsed.data.slug !== undefined ? { slug: parsed.data.slug } : {}),
          ...(parsed.data.description !== undefined ? { description: parsed.data.description || null } : {}),
          ...(parsed.data.isPublic !== undefined ? { isPublic: parsed.data.isPublic } : {}),
          ...(parsed.data.brandName !== undefined ? { brandName: parsed.data.brandName || null } : {}),
          ...(parsed.data.brandColor !== undefined ? { brandColor: parsed.data.brandColor } : {}),
        },
        select: { id: true, isPublic: true },
      });
      if (parsed.data.monitorIds) {
        await tx.statusPageMonitor.deleteMany({ where: { statusPageId: id } });
        if (parsed.data.monitorIds.length) {
          await tx.statusPageMonitor.createMany({
            data: parsed.data.monitorIds.map((monitorId, position) => ({ statusPageId: id, monitorId, position })),
          });
        }
      }
      await tx.auditLog.create({
        data: {
          teamId: access.membership.teamId,
          actorId: access.user.id,
          action: "status_page.updated",
          targetType: "StatusPage",
          targetId: id,
          metadata: { isPublic: updated.isPublic },
        },
      });
      return tx.statusPage.findFirstOrThrow({ where: { id, teamId: access.membership.teamId }, select: pageSelect });
    });
    return apiSuccess(page);
  } catch (error) {
    if (isUniqueConstraintError(error)) return apiError(409, "SLUG_TAKEN", "That status page slug is already in use.");
    throw error;
  }
}

export async function DELETE(_request: Request, { params }: RouteParams) {
  const access = await requireDefaultTeamAccess(["Owner", "Admin"]);
  if (!access.ok) return apiAuthError(access.reason);
  const { id } = await params;
  const deleted = await prisma.$transaction(async (tx) => {
    const page = await tx.statusPage.findFirst({
      where: { id, teamId: access.membership.teamId },
      select: { id: true, name: true },
    });
    if (!page) return null;
    await tx.statusPage.delete({ where: { id } });
    await tx.auditLog.create({
      data: {
        teamId: access.membership.teamId,
        actorId: access.user.id,
        action: "status_page.deleted",
        targetType: "StatusPage",
        targetId: id,
      },
    });
    return page;
  });
  return deleted ? apiSuccess({ deleted: true }) : apiError(404, "NOT_FOUND", "Status page not found.");
}
