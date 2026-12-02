import Redis from "ioredis";

let client: Redis | undefined;

export function getRedisClient() {
  if (client) return client;
  const url = process.env.REDIS_URL;
  if (!url) throw new Error("REDIS_URL must be configured for monitor checks.");
  client = new Redis(url, { maxRetriesPerRequest: 1, enableReadyCheck: true });
  return client;
}

export async function closeRedisClient() {
  if (!client) return;
  const current = client;
  client = undefined;
  await current.quit();
}
