import { randomUUID } from "node:crypto";
import type Redis from "ioredis";

const releaseScript = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0
`;

const keyFor = (monitorId: string) => `pulsewatch:monitor-lock:${monitorId}`;

export async function acquireMonitorLock(redis: Redis, monitorId: string, ttlMs: number) {
  const token = randomUUID();
  const result = await redis.set(keyFor(monitorId), token, "PX", ttlMs, "NX");
  return result === "OK" ? token : null;
}

export async function releaseMonitorLock(redis: Redis, monitorId: string, token: string) {
  await redis.eval(releaseScript, 1, keyFor(monitorId), token);
}
