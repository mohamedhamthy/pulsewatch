import assert from "node:assert/strict";
import test from "node:test";
import { transitionMonitorState } from "../lib/monitor-state";
import { reconcileMonitorSchedules, type SchedulerQueue } from "../worker/monitor-schedule";
import { shouldRetryMonitorCheck } from "../worker/monitor-retry-policy";
import { createGracefulShutdown } from "../worker/shutdown";

test("one transient failure does not mark a monitor down; threshold and recovery transitions are stable", () => {
  const firstFailure = transitionMonitorState("Operational", 0, 2, false);
  assert.deepEqual(firstFailure, { status: "Operational", consecutiveFailures: 1 });
  const secondFailure = transitionMonitorState(firstFailure.status, firstFailure.consecutiveFailures, 2, false);
  assert.deepEqual(secondFailure, { status: "Down", consecutiveFailures: 2 });
  assert.deepEqual(transitionMonitorState(secondFailure.status, secondFailure.consecutiveFailures, 2, true), {
    status: "Operational",
    consecutiveFailures: 0,
  });
  assert.deepEqual(transitionMonitorState("Paused", 1, 2, false), { status: "Paused", consecutiveFailures: 1 });
  assert.deepEqual(transitionMonitorState("Operational", 0, 1, false), { status: "Down", consecutiveFailures: 1 });
});

test("reconciliation upserts stable schedules, updates changed intervals, and removes paused or deleted monitors", async () => {
  const schedulers = new Map<string, { key: string; every?: number; name: string }>();
  const upserts: string[] = [];
  const queue = {
    async getJobSchedulers() {
      return [...schedulers.values()];
    },
    async upsertJobScheduler(id: string, repeat: { every: number }, template: { name: string; data: { monitorId: string } }) {
      schedulers.set(id, { key: id, every: repeat.every, name: template.name });
      upserts.push(id);
      return undefined as never;
    },
    async removeJobScheduler(id: string) {
      return schedulers.delete(id);
    },
  } satisfies SchedulerQueue;
  const monitors = [
    { id: "one", intervalSeconds: 60, status: "Operational" },
    { id: "five", intervalSeconds: 300, status: "Unknown" },
    { id: "ten", intervalSeconds: 600, status: "Down" },
    { id: "paused", intervalSeconds: 60, status: "Paused" },
  ];

  const first = await reconcileMonitorSchedules(queue, monitors);
  assert.deepEqual(first, { scheduled: 3, removed: 0, invalid: 0 });
  assert.equal(upserts.length, 3);
  await reconcileMonitorSchedules(queue, monitors);
  assert.equal(upserts.length, 3, "an unchanged scheduler must not be reset on every reconciliation");

  await reconcileMonitorSchedules(queue, [{ ...monitors[0], intervalSeconds: 120 }]);
  assert.equal(upserts.length, 4, "a changed interval updates the existing scheduler");
  assert.deepEqual([...schedulers.keys()], ["monitor:one"]);
});

test("rejects monitoring intervals below the one-minute abuse floor", async () => {
  const queue = {
    async getJobSchedulers() { return []; },
    async upsertJobScheduler() { return undefined as never; },
    async removeJobScheduler() { return false; },
  } satisfies SchedulerQueue;
  const result = await reconcileMonitorSchedules(queue, [{ id: "bad", intervalSeconds: 30, status: "Operational" }]);
  assert.deepEqual(result, { scheduled: 0, removed: 0, invalid: 1 });
});

test("retries transient and unexpected-status failures with a finite attempt budget", () => {
  const timeout = { success: false, statusCode: null, responseTimeMs: null, errorCode: "TIMEOUT", errorDetails: "timeout" };
  const blocked = { ...timeout, errorCode: "PRIVATE_ADDRESS" };
  const success = { ...timeout, success: true, errorCode: null };
  assert.equal(shouldRetryMonitorCheck(timeout, 0, 3), true);
  assert.equal(shouldRetryMonitorCheck(timeout, 2, 3), false);
  assert.equal(shouldRetryMonitorCheck(blocked, 0, 3), false);
  assert.equal(shouldRetryMonitorCheck(success, 0, 3), false);
});

test("graceful shutdown is idempotent and closes scheduling, server, worker, queue and clients", async () => {
  const calls: string[] = [];
  const shutdown = createGracefulShutdown({
    stopScheduling: () => { calls.push("schedule"); },
    server: { close: (callback) => { calls.push("server"); callback(); } },
    worker: { close: async () => { calls.push("worker"); } },
    queue: { close: async () => { calls.push("queue"); } },
    redisClients: [{ quit: async () => { calls.push("redis"); } }, { quit: async () => { calls.push("redis"); } }],
    disconnectDatabase: async () => { calls.push("database"); },
  });
  const first = shutdown();
  const second = shutdown();
  assert.equal(first, second);
  await first;
  assert.deepEqual(calls, ["schedule", "server", "worker", "queue", "redis", "redis", "database"]);
});
