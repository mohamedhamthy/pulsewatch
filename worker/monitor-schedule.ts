import type { JobSchedulerTemplateOptions, Queue } from "bullmq";

export type MonitorSchedule = { id: string; intervalSeconds: number; status: string };
export type MonitorCheckJob = { monitorId: string };

export const monitorSchedulerId = (monitorId: string) => `monitor:${monitorId}`;

export function monitorIntervalMs(intervalSeconds: number) {
  if (!Number.isInteger(intervalSeconds) || intervalSeconds < 60 || intervalSeconds > 3600) {
    throw new Error("Monitor intervals must be between 60 and 3600 seconds.");
  }
  return intervalSeconds * 1000;
}

export type SchedulerQueue = Pick<Queue<MonitorCheckJob>, "getJobSchedulers" | "upsertJobScheduler" | "removeJobScheduler">;

const retryOptions: JobSchedulerTemplateOptions = {
  attempts: 3,
  backoff: { type: "exponential", delay: 1000 },
  removeOnComplete: 1000,
  removeOnFail: 1000,
};

export async function reconcileMonitorSchedules(queue: SchedulerQueue, monitors: MonitorSchedule[]) {
  const active = new Map<string, MonitorSchedule>();
  let invalid = 0;
  for (const monitor of monitors) {
    if (monitor.status === "Paused") continue;
    try {
      monitorIntervalMs(monitor.intervalSeconds);
      active.set(monitorSchedulerId(monitor.id), monitor);
    } catch {
      invalid += 1;
    }
  }
  const schedulers = await queue.getJobSchedulers(0, -1, true);
  const existing = new Map(schedulers.map((scheduler) => [scheduler.key, scheduler]));
  let removed = 0;
  for (const scheduler of schedulers) {
    if (scheduler.key.startsWith("monitor:") && !active.has(scheduler.key)) {
      if (await queue.removeJobScheduler(scheduler.key)) removed += 1;
    }
  }

  for (const [id, monitor] of active) {
    const every = monitorIntervalMs(monitor.intervalSeconds);
    if (existing.get(id)?.every === every && existing.get(id)?.name === "monitor-check") continue;
    await queue.upsertJobScheduler(
      id,
      { every },
      { name: "monitor-check", data: { monitorId: monitor.id }, opts: retryOptions },
    );
  }
  return { scheduled: active.size, removed, invalid };
}
