import { apiAuthError, apiError, apiSuccess } from "@/lib/api-response";
import { requireDefaultTeamAccess } from "@/lib/authz";
import { prisma } from "@/lib/prisma";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireDefaultTeamAccess(["Owner", "Admin", "Member"]);
  if (!access.ok) return apiAuthError(access.reason);
  const { id } = await params;
  const existing = await prisma.monitor.findFirst({
    where: { id, teamId: access.membership.teamId },
    select: { id: true, status: true },
  });
  if (!existing) return apiError(404, "NOT_FOUND", "Monitor not found.");
  if (existing.status === "Paused") return apiError(409, "ALREADY_PAUSED", "This monitor is already paused.");
  const monitor = await prisma.$transaction(async (tx) => {
    const updated = await tx.monitor.update({ where: { id }, data: { status: "Paused", pausedAt: new Date() } });
    await tx.auditLog.create({
      data: { teamId: access.membership.teamId, actorId: access.user.id, action: "monitor.paused", targetType: "Monitor", targetId: id },
    });
    return updated;
  });
  return apiSuccess({ id: monitor.id, status: monitor.status, pausedAt: monitor.pausedAt });
}
