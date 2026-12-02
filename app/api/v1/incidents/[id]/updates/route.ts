import { apiAuthError, apiError, apiSuccess } from "@/lib/api-response";
import { requireDefaultTeamAccess } from "@/lib/authz";
import { createTeamNotifications } from "@/lib/notification-events";
import { createRealtimeOutbox } from "@/lib/realtime-events";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { incidentUpdateSchema } from "@/lib/validation/incident";

type RouteParams = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteParams) {
  const access = await requireDefaultTeamAccess(["Owner", "Admin", "Member"]);
  if (!access.ok) return apiAuthError(access.reason);
  const limited = await consumeRateLimit("incident-update", access.user.id, 30, 60 * 1000);
  if (!limited.allowed) return apiError(429, "RATE_LIMITED", "Too many incident updates. Try again shortly.");
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
  const parsed = incidentUpdateSchema.safeParse(body);
  if (!parsed.success) return apiError(422, "VALIDATION_ERROR", "Incident update is invalid.");

  const result = await prisma.$transaction(async (tx) => {
    const incident = await tx.incident.findFirst({
      where: { id, teamId: access.membership.teamId },
      select: { id: true, teamId: true, monitorId: true, title: true, status: true, severity: true, resolvedAt: true },
    });
    if (!incident) return null;
    const nextStatus = parsed.data.status ?? incident.status;
    const nextSeverity = parsed.data.severity ?? incident.severity;
    const updatedAt = new Date();
    const update = await tx.incidentUpdate.create({
      data: {
        incidentId: incident.id,
        authorId: access.user.id,
        status: parsed.data.status ?? null,
        message: parsed.data.message,
        isPublic: parsed.data.publishPublicly,
      },
    });
    const updated = await tx.incident.update({
      where: { id: incident.id },
      data: {
        status: nextStatus,
        severity: nextSeverity,
        resolvedAt: nextStatus === "Resolved" ? incident.resolvedAt ?? updatedAt : null,
      },
    });
    await tx.auditLog.create({
      data: {
        teamId: incident.teamId,
        actorId: access.user.id,
        action: "incident.updated",
        targetType: "Incident",
        targetId: incident.id,
        metadata: { status: nextStatus, severity: nextSeverity },
      },
    });
    const resolved = nextStatus === "Resolved" && incident.status !== "Resolved";
    await createRealtimeOutbox(tx, {
      dedupeKey: `incident-update:${update.id}`,
      eventType: resolved ? "incident:resolved" : "incident:updated",
      audienceType: "team",
      audienceId: incident.teamId,
      payload: {
        id: incident.id,
        monitorId: incident.monitorId,
        status: nextStatus,
        severity: nextSeverity,
        updateId: update.id,
        updatedAt: update.createdAt.toISOString(),
      },
    });
    await createTeamNotifications(tx, {
      teamId: incident.teamId,
      incidentId: incident.id,
      eventKey: `incident-update:${update.id}`,
      type: resolved ? "Recovery" : "Incident",
      title: resolved ? `${incident.title} resolved` : `${incident.title} updated`,
      message: parsed.data.message,
    });
    return { incident: updated, update };
  });
  if (!result) return apiError(404, "NOT_FOUND", "Incident not found.");
  return apiSuccess(result, 201);
}
