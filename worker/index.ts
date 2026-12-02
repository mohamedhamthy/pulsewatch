import { createServer } from "node:http";
import Redis from "ioredis";
import { Queue, Worker, type Job } from "bullmq";
import { prisma } from "../lib/prisma";
import { acquireMonitorLock, releaseMonitorLock } from "../lib/monitor-lock";
import { logger } from "./logger";
import { createMonitorProcessor } from "./monitor-processor";
import { reconcileMonitorSchedules, type MonitorCheckJob } from "./monitor-schedule";
import { createGracefulShutdown } from "./shutdown";
import { publishPendingRealtimeEvents } from "../lib/realtime-events";
import { createNotificationEmailProcessor, type NotificationEmailJob } from "./notification-processor";
import { notificationEmailJobId } from "../lib/notification-idempotency";

const queueName = "pulsewatch-monitor-checks";
const notificationQueueName = "pulsewatch-notification-emails";
const redisUrl = process.env.REDIS_URL;
if (!redisUrl) throw new Error("REDIS_URL is required to start the monitoring worker.");

const concurrency = Number(process.env.MONITOR_WORKER_CONCURRENCY ?? "5");
if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 50) {
  throw new Error("MONITOR_WORKER_CONCURRENCY must be an integer from 1 to 50.");
}
const healthPort = Number(process.env.WORKER_HEALTH_PORT ?? "3031");
if (!Number.isInteger(healthPort) || healthPort < 1 || healthPort > 65535) {
  throw new Error("WORKER_HEALTH_PORT must be a valid TCP port.");
}

const queueRedis = new Redis(redisUrl, { maxRetriesPerRequest: null, enableReadyCheck: true });
const workerRedis = new Redis(redisUrl, { maxRetriesPerRequest: null, enableReadyCheck: true });
const lockRedis = new Redis(redisUrl, { maxRetriesPerRequest: null, enableReadyCheck: true });
const queue = new Queue<MonitorCheckJob>(queueName, {
  connection: queueRedis,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 1000 },
    removeOnComplete: 1000,
    removeOnFail: 1000,
  },
});
const notificationQueue = new Queue<NotificationEmailJob>(notificationQueueName, {
  connection: queueRedis,
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: "exponential", delay: 2000 },
    removeOnComplete: 1000,
    removeOnFail: 1000,
  },
});
const worker = new Worker<MonitorCheckJob>(queueName, createMonitorProcessor(lockRedis), {
  connection: workerRedis,
  concurrency,
  lockDuration: 120000,
  stalledInterval: 30000,
});
const notificationWorker = new Worker<NotificationEmailJob>(notificationQueueName, createNotificationEmailProcessor(), {
  connection: workerRedis,
  concurrency: 3,
  lockDuration: 60000,
});

let lastReconcileAt = 0;
let reconciliationRunning = false;
let schedulerTimer: NodeJS.Timeout | undefined;
let notificationTimer: NodeJS.Timeout | undefined;
let notificationReconciliationRunning = false;

const healthServer = createServer((request, response) => {
  if (request.method !== "GET" || request.url !== "/healthz") {
    response.writeHead(404).end();
    return;
  }
  void lockRedis.ping().then((pong) => {
    const healthy = pong === "PONG" && worker.isRunning() && notificationWorker.isRunning() && Date.now() - lastReconcileAt < 60000;
    response.writeHead(healthy ? 200 : 503, { "content-type": "application/json" });
    response.end(JSON.stringify({
      status: healthy ? "ok" : "degraded",
      workerRunning: worker.isRunning(),
      notificationWorkerRunning: notificationWorker.isRunning(),
      schedulerReconciledAt: lastReconcileAt ? new Date(lastReconcileAt).toISOString() : null,
    }));
  }).catch(() => {
    response.writeHead(503, { "content-type": "application/json" });
    response.end(JSON.stringify({ status: "degraded" }));
  });
});

async function reconcileSchedules() {
  if (reconciliationRunning) return;
  reconciliationRunning = true;
  let coordinatorToken: string | null = null;
  try {
    coordinatorToken = await acquireMonitorLock(lockRedis, "scheduler-reconcile", 60000);
    if (!coordinatorToken) return;
    const monitors = await prisma.monitor.findMany({
      where: { status: { not: "Paused" } },
      select: { id: true, intervalSeconds: true, status: true },
    });
    const result = await reconcileMonitorSchedules(queue, monitors);
    lastReconcileAt = Date.now();
    logger.info("scheduler.reconciled", result);
  } finally {
    try {
      if (coordinatorToken) await releaseMonitorLock(lockRedis, "scheduler-reconcile", coordinatorToken);
    } finally {
      reconciliationRunning = false;
    }
  }
}

async function reconcileNotificationWork() {
  if (notificationReconciliationRunning) return;
  notificationReconciliationRunning = true;
  try {
    const staleBefore = new Date(Date.now() - 10 * 60 * 1000);
    await prisma.notification.updateMany({
      where: { emailStatus: "Processing", emailProcessingAt: { lt: staleBefore } },
      data: { emailStatus: "Pending", emailProcessingAt: null },
    });
    const pending = await prisma.notification.findMany({
      where: { emailStatus: "Pending" },
      orderBy: { createdAt: "asc" },
      take: 100,
      select: { id: true },
    });
    for (const notification of pending) {
      await notificationQueue.add(
        "send-notification-email",
        { notificationId: notification.id },
        { jobId: notificationEmailJobId(notification.id) },
      );
    }
    const realtime = await publishPendingRealtimeEvents(lockRedis);
    if (realtime.published || realtime.failed) {
      logger.info("realtime.outbox.processed", realtime);
    }
  } finally {
    notificationReconciliationRunning = false;
  }
}

worker.on("completed", (job: Job<MonitorCheckJob>) => {
  logger.info("job.completed", { jobId: job.id, monitorId: job.data.monitorId });
});
worker.on("failed", (job, error) => {
  if (!job) {
    logger.error("job.failed", { error: error.message });
    return;
  }
  const attempts = job.opts.attempts ?? 1;
  logger.warn("job.failed", {
    jobId: job.id,
    monitorId: job.data.monitorId,
    attempt: job.attemptsMade,
    willRetry: job.attemptsMade < attempts,
    error: error.message,
  });
});
worker.on("error", (error) => logger.error("worker.error", { error: error.message }));
queue.on("error", (error) => logger.error("queue.error", { error: error.message }));
notificationWorker.on("completed", (job: Job<NotificationEmailJob>) => {
  logger.info("notification.job.completed", { jobId: job.id, notificationId: job.data.notificationId });
});
notificationWorker.on("failed", (job, error) => {
  logger.warn("notification.job.failed", {
    notificationId: job?.data.notificationId,
    attempt: job?.attemptsMade,
    errorType: error.name,
  });
});
notificationWorker.on("error", (error) => logger.error("notification.worker.error", { error: error.message }));
notificationQueue.on("error", (error) => logger.error("notification.queue.error", { error: error.message }));

let stopping = false;
const shutdown = createGracefulShutdown({
  stopScheduling: () => {
    stopping = true;
    if (schedulerTimer) clearInterval(schedulerTimer);
    if (notificationTimer) clearInterval(notificationTimer);
  },
  server: healthServer,
  worker: { close: async () => { await Promise.all([worker.close(), notificationWorker.close()]); } },
  queue: { close: async () => { await Promise.all([queue.close(), notificationQueue.close()]); } },
  redisClients: [workerRedis, queueRedis, lockRedis],
  disconnectDatabase: () => prisma.$disconnect(),
});

async function start() {
  await Promise.all([prisma.$connect(), queueRedis.ping(), workerRedis.ping(), lockRedis.ping()]);
  if (stopping) return;
  await worker.waitUntilReady();
  await notificationWorker.waitUntilReady();
  if (stopping) return;
  await new Promise<void>((resolve, reject) => {
    healthServer.once("error", reject);
    healthServer.listen(healthPort, "0.0.0.0", resolve);
  });
  if (stopping) return;
  schedulerTimer = setInterval(() => {
    void reconcileSchedules().catch((error: unknown) => {
      logger.error("scheduler.reconcile.failed", { error: error instanceof Error ? error.message : "unknown" });
    });
  }, 15000);
  notificationTimer = setInterval(() => {
    void reconcileNotificationWork().catch((error: unknown) => {
      logger.error("notification.reconcile.failed", { error: error instanceof Error ? error.message : "unknown" });
    });
  }, 5000);
  await reconcileSchedules();
  await reconcileNotificationWork();
  logger.info("worker.started", { concurrency, healthPort, queue: queueName });
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    logger.info("worker.shutdown.requested", { signal });
    void shutdown().then(() => logger.info("worker.stopped", { signal })).catch((error: unknown) => {
      logger.error("worker.shutdown.failed", { error: error instanceof Error ? error.message : "unknown" });
      process.exitCode = 1;
    });
  });
}

void start().catch(async (error: unknown) => {
  logger.error("worker.start.failed", { error: error instanceof Error ? error.message : "unknown" });
  await shutdown().catch((shutdownError: unknown) => {
    logger.error("worker.startup.cleanup.failed", { error: shutdownError instanceof Error ? shutdownError.message : "unknown" });
  });
  process.exitCode = 1;
});
