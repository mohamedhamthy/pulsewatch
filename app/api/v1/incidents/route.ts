import { apiAuthError, apiError, apiSuccess } from "@/lib/api-response";
import { requireDefaultTeamAccess } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { incidentListQuerySchema } from "@/lib/validation/incident";

export async function GET(request: Request) {
  const access = await requireDefaultTeamAccess();
  if (!access.ok) return apiAuthError(access.reason);
  const query = incidentListQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return apiError(400, "INVALID_QUERY", "Incident filters are invalid.");
  const { page, pageSize, search, status, severity } = query.data;
  const where = {
    teamId: access.membership.teamId,
    ...(status ? { status } : {}),
    ...(severity ? { severity } : {}),
    ...(search ? {
      OR: [
        { title: { contains: search, mode: "insensitive" as const } },
        { summary: { contains: search, mode: "insensitive" as const } },
        { monitor: { name: { contains: search, mode: "insensitive" as const } } },
      ],
    } : {}),
  };
  const [incidents, total, activeCount, counts] = await prisma.$transaction([
    prisma.incident.findMany({
      where,
      orderBy: { startedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        title: true,
        summary: true,
        status: true,
        severity: true,
        startedAt: true,
        resolvedAt: true,
        updatedAt: true,
        monitor: { select: { id: true, name: true, status: true } },
        _count: { select: { updates: true } },
      },
    }),
    prisma.incident.count({ where }),
    prisma.incident.count({ where: { teamId: access.membership.teamId, status: { not: "Resolved" } } }),
    prisma.incident.groupBy({
      by: ["status"],
      where: { teamId: access.membership.teamId },
      orderBy: { status: "asc" },
      _count: { _all: true },
    }),
  ]);
  const now = Date.now();
  const statusCounts = Object.fromEntries(counts.map(({ status, _count }) => [
    status,
    _count && typeof _count === "object" && "_all" in _count ? _count._all : 0,
  ]));
  return apiSuccess(incidents.map((incident) => ({
    ...incident,
    durationSeconds: Math.max(0, Math.floor(((incident.resolvedAt?.getTime() ?? now) - incident.startedAt.getTime()) / 1000)),
  })), 200, {
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
    activeCount,
    investigatingCount: statusCounts.Investigating ?? 0,
    monitoringCount: statusCounts.Monitoring ?? 0,
    resolvedCount: statusCounts.Resolved ?? 0,
  });
}
