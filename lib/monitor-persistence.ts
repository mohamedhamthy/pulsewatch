import { prisma } from "./prisma";
import type { CheckResult } from "./monitor-checker";
import { transitionMonitorState } from "./monitor-state";
import { createRealtimeOutbox } from "./realtime-events";
import { createTeamNotifications } from "./notification-events";
import { isMonitorRecovered, isNewOutage } from "./incident-state";

export async function persistMonitorCheck(monitorId: string, result: CheckResult, paused = false) {
  const checkedAt = new Date();
  return prisma.$transaction(async (tx) => {
    const monitor = await tx.monitor.findUnique({
      where: { id: monitorId },
      select: {
        id: true,
        teamId: true,
        name: true,
        status: true,
        consecutiveFailures: true,
        failureThreshold: true,
      },
    });
    if (!monitor) return null;

    const isPaused = paused || monitor.status === "Paused";
    const before = monitor.status;
    const transition = isPaused
      ? { status: before, consecutiveFailures: monitor.consecutiveFailures }
      : transitionMonitorState(before, monitor.consecutiveFailures, monitor.failureThreshold, result.success);
    const check = await tx.monitorCheck.create({
      data: {
        monitorId,
        checkedAt,
        success: result.success,
        statusCode: result.statusCode,
        responseTimeMs: result.responseTimeMs,
        errorCode: result.errorCode,
        errorDetails: result.errorDetails,
      },
    });
    await tx.monitor.update({
      where: { id: monitorId },
      data: {
        status: transition.status,
        consecutiveFailures: transition.consecutiveFailures,
        lastCheckedAt: checkedAt,
        lastResponseTimeMs: result.responseTimeMs,
      },
    });
    await createRealtimeOutbox(tx, {
      dedupeKey: `monitor-check:${check.id}`,
      eventType: "monitor:check-completed",
      audienceType: "team",
      audienceId: monitor.teamId,
      payload: {
        monitorId,
        checkId: check.id,
        success: result.success,
        statusCode: result.statusCode,
        responseTimeMs: result.responseTimeMs,
        checkedAt: checkedAt.toISOString(),
      },
    });
    if (before !== transition.status) {
      await createRealtimeOutbox(tx, {
        dedupeKey: `monitor-status:${monitorId}:${check.id}`,
        eventType: "monitor:status",
        audienceType: "team",
        audienceId: monitor.teamId,
        payload: { monitorId, status: transition.status, checkedAt: checkedAt.toISOString() },
      });
    }

    if (isNewOutage(before, transition.status)) {
      const incident = await tx.incident.create({
        data: {
          teamId: monitor.teamId,
          monitorId,
          title: `${monitor.name} is unavailable`,
          summary: result.errorDetails ?? "The configured number of consecutive checks failed.",
          severity: "Major",
          status: "Investigating",
          startedAt: checkedAt,
          updates: {
            create: {
              status: "Investigating",
              message: "The configured number of consecutive checks failed.",
              isPublic: true,
            },
          },
        },
        select: { id: true },
      });
      await tx.auditLog.create({
        data: {
          teamId: monitor.teamId,
          action: "monitor.outage_detected",
          targetType: "Incident",
          targetId: incident.id,
          metadata: { monitorId, failureThreshold: monitor.failureThreshold },
        },
      });
      await createRealtimeOutbox(tx, {
        dedupeKey: `incident-created:${incident.id}`,
        eventType: "incident:created",
        audienceType: "team",
        audienceId: monitor.teamId,
        payload: {
          id: incident.id,
          monitorId,
          title: `${monitor.name} is unavailable`,
          severity: "Major",
          status: "Investigating",
          startedAt: checkedAt.toISOString(),
        },
      });
      await createTeamNotifications(tx, {
        teamId: monitor.teamId,
        incidentId: incident.id,
        eventKey: `incident-created:${incident.id}`,
        type: "Incident",
        title: `${monitor.name} is down`,
        message: result.errorDetails ?? "The monitor crossed its consecutive failure threshold.",
      });
    } else if (isMonitorRecovered(result.success, transition.status)) {
      const incident = await tx.incident.findFirst({
        where: { monitorId, teamId: monitor.teamId, status: { not: "Resolved" } },
        orderBy: { startedAt: "desc" },
        select: { id: true },
      });
      if (incident) {
        await tx.incident.update({
          where: { id: incident.id },
          data: { status: "Resolved", resolvedAt: checkedAt },
        });
        await tx.incidentUpdate.create({
          data: {
            incidentId: incident.id,
            status: "Resolved",
            message: "A successful check confirmed the monitor has recovered.",
            isPublic: true,
          },
        });
        await tx.auditLog.create({
          data: {
            teamId: monitor.teamId,
            action: "monitor.recovered",
            targetType: "Incident",
            targetId: incident.id,
            metadata: { monitorId },
          },
        });
        await createRealtimeOutbox(tx, {
          dedupeKey: `incident-resolved:${incident.id}`,
          eventType: "incident:resolved",
          audienceType: "team",
          audienceId: monitor.teamId,
          payload: { id: incident.id, monitorId, status: "Resolved", resolvedAt: checkedAt.toISOString() },
        });
        await createTeamNotifications(tx, {
          teamId: monitor.teamId,
          incidentId: incident.id,
          eventKey: `incident-recovered:${incident.id}`,
          type: "Recovery",
          title: `${monitor.name} has recovered`,
          message: "A successful check confirmed the monitor has recovered.",
        });
      }
    }
    return check;
  });
}
