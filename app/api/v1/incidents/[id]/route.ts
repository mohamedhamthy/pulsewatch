import { apiAuthError, apiError, apiSuccess } from "@/lib/api-response";
import { requireDefaultTeamAccess } from "@/lib/authz";
import { prisma } from "@/lib/prisma";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteParams) {
  const access = await requireDefaultTeamAccess();
  if (!access.ok) return apiAuthError(access.reason);
  const { id } = await params;
  const incident = await prisma.incident.findFirst({
    where: { id, teamId: access.membership.teamId },
    include: {
      monitor: { select: { id: true, name: true, url: true, status: true, type: true } },
      updates: {
        orderBy: { createdAt: "desc" },
        include: { author: { select: { name: true } } },
      },
    },
  });
  if (!incident) return apiError(404, "NOT_FOUND", "Incident not found.");
  const now = Date.now();
  return apiSuccess({
    ...incident,
    durationSeconds: Math.max(0, Math.floor(((incident.resolvedAt?.getTime() ?? now) - incident.startedAt.getTime()) / 1000)),
  });
}
