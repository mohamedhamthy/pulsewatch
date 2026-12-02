import type { Monitor, MonitorCheck } from "@prisma/client";

type MonitorWithChecks = Monitor & { checks: Pick<MonitorCheck, "success" | "responseTimeMs">[] };

export function monitorDto(monitor: MonitorWithChecks) {
  const checks = monitor.checks;
  const uptimePercent = checks.length
    ? Math.round((checks.filter((check) => check.success).length / checks.length) * 10000) / 100
    : null;
  return {
    id: monitor.id,
    name: monitor.name,
    url: monitor.url,
    method: monitor.method,
    type: monitor.type,
    status: monitor.status,
    intervalSeconds: monitor.intervalSeconds,
    timeoutMs: monitor.timeoutMs,
    failureThreshold: monitor.failureThreshold,
    expectedStatusCodes: monitor.expectedStatusCodes,
    lastCheckedAt: monitor.lastCheckedAt,
    lastResponseTimeMs: monitor.lastResponseTimeMs,
    uptimePercent,
    checksSampled: checks.length,
    createdAt: monitor.createdAt,
    updatedAt: monitor.updatedAt,
  };
}
