import type { Job } from "bullmq";
import type Redis from "ioredis";
import { prisma } from "../lib/prisma";
import { acquireMonitorLock, releaseMonitorLock } from "../lib/monitor-lock";
import { performMonitorCheck } from "../lib/monitor-checker";
import { persistMonitorCheck } from "../lib/monitor-persistence";
import { logger } from "./logger";
import { shouldRetryMonitorCheck } from "./monitor-retry-policy";
import type { MonitorCheckJob } from "./monitor-schedule";

export function createMonitorProcessor(lockRedis: Redis) {
  return async (job: Job<MonitorCheckJob>) => {
    const { monitorId } = job.data;
    const monitor = await prisma.monitor.findUnique({ where: { id: monitorId } });
    if (!monitor || monitor.status === "Paused") {
      logger.info("monitor.check.skipped", { monitorId, reason: monitor ? "paused" : "deleted", jobId: job.id });
      return { skipped: true };
    }

    const lockToken = await acquireMonitorLock(lockRedis, monitorId, monitor.timeoutMs + 30000);
    if (!lockToken) {
      logger.warn("monitor.check.skipped", { monitorId, reason: "already-running", jobId: job.id });
      return { skipped: true };
    }

    try {
      const current = await prisma.monitor.findUnique({ where: { id: monitorId } });
      if (!current || current.status === "Paused") {
        logger.info("monitor.check.skipped", { monitorId, reason: current ? "paused" : "deleted", jobId: job.id });
        return { skipped: true };
      }

      const result = await performMonitorCheck(current);
      const check = await persistMonitorCheck(monitorId, result);
      if (!check) return { skipped: true };

      logger.info("monitor.check.completed", {
        monitorId,
        checkId: check.id,
        success: result.success,
        statusCode: result.statusCode,
        responseTimeMs: result.responseTimeMs,
        errorCode: result.errorCode,
        attempt: job.attemptsMade + 1,
      });

      const maxAttempts = job.opts.attempts ?? 1;
      if (shouldRetryMonitorCheck(result, job.attemptsMade, maxAttempts)) {
        throw new Error(`Retryable monitor check failure: ${result.errorCode ?? "UNKNOWN"}`);
      }
      return { checkId: check.id, success: result.success };
    } finally {
      await releaseMonitorLock(lockRedis, monitorId, lockToken);
    }
  };
}
