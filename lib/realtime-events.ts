import { z } from "zod";
import type { Prisma } from "@prisma/client";
import type Redis from "ioredis";
import { prisma } from "./prisma";
import { acquireMonitorLock, releaseMonitorLock } from "./monitor-lock";
import { realtimeEventNames, type RealtimeEventName } from "./realtime-types";

export type RealtimeAudience = "team" | "user";
export type RealtimeEventInput = {
  eventType: RealtimeEventName;
  audienceType: RealtimeAudience;
  audienceId: string;
  payload: Prisma.InputJsonObject;
};

const eventSchema = z.object({
  eventType: z.enum(realtimeEventNames),
  audienceType: z.enum(["team", "user"]),
  audienceId: z.string().min(1).max(128),
  payload: z.record(z.string(), z.unknown()),
});

export const realtimeChannel = "pulsewatch:realtime:events:v1";

export async function createRealtimeOutbox(
  tx: Prisma.TransactionClient,
  event: RealtimeEventInput & { dedupeKey: string },
) {
  await tx.realtimeEventOutbox.createMany({
    data: [{
      dedupeKey: event.dedupeKey,
      eventType: event.eventType,
      audienceType: event.audienceType,
      audienceId: event.audienceId,
      payload: event.payload,
    }],
    skipDuplicates: true,
  });
}

export async function publishPendingRealtimeEvents(redis: Redis) {
  const pending = await prisma.realtimeEventOutbox.findMany({
    where: { publishedAt: null, nextAttemptAt: { lte: new Date() } },
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  let published = 0;
  let failed = 0;
  for (const record of pending) {
    const lockToken = await acquireMonitorLock(redis, `realtime-outbox:${record.id}`, 30000);
    if (!lockToken) continue;
    try {
      const event = eventSchema.safeParse({
        eventType: record.eventType,
        audienceType: record.audienceType,
        audienceId: record.audienceId,
        payload: record.payload,
      });
      if (!event.success) {
        await prisma.realtimeEventOutbox.updateMany({
          where: { id: record.id, publishedAt: null },
          data: { attempts: { increment: 1 }, nextAttemptAt: new Date(Date.now() + 60 * 60 * 1000) },
        });
        failed += 1;
        continue;
      }
      await redis.publish(realtimeChannel, JSON.stringify(event.data));
      const updated = await prisma.realtimeEventOutbox.updateMany({
        where: { id: record.id, publishedAt: null },
        data: { publishedAt: new Date() },
      });
      if (updated.count) published += 1;
    } catch {
      const nextAttemptSeconds = Math.min(60, 2 ** Math.min(record.attempts, 6));
      await prisma.realtimeEventOutbox.updateMany({
        where: { id: record.id, publishedAt: null },
        data: { attempts: { increment: 1 }, nextAttemptAt: new Date(Date.now() + nextAttemptSeconds * 1000) },
      });
      failed += 1;
    } finally {
      await releaseMonitorLock(redis, `realtime-outbox:${record.id}`, lockToken);
    }
  }
  return { published, failed };
}
