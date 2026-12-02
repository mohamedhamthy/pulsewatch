import "server-only";
import { createHmac } from "node:crypto";
import { getAuthSecret } from "@/lib/env";
import { prisma } from "@/lib/prisma";

export async function consumeRateLimit(
  scope: string,
  subject: string,
  limit: number,
  windowMs: number,
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const keyHash = createHmac("sha256", getAuthSecret()).update(`${scope}:${subject}`).digest("hex");
  const rows = await prisma.$queryRaw<{ attempts: number; windowExpiresAt: Date }[]>`
    INSERT INTO "RateLimitBucket" ("keyHash", "attempts", "windowExpiresAt", "createdAt", "updatedAt")
    VALUES (${keyHash}, 1, NOW() + (${windowMs} * INTERVAL '1 millisecond'), NOW(), NOW())
    ON CONFLICT ("keyHash") DO UPDATE SET
      "attempts" = CASE
        WHEN "RateLimitBucket"."windowExpiresAt" <= NOW() THEN 1
        ELSE "RateLimitBucket"."attempts" + 1
      END,
      "windowExpiresAt" = CASE
        WHEN "RateLimitBucket"."windowExpiresAt" <= NOW()
          THEN NOW() + (${windowMs} * INTERVAL '1 millisecond')
        ELSE "RateLimitBucket"."windowExpiresAt"
      END,
      "updatedAt" = NOW()
    WHERE "RateLimitBucket"."windowExpiresAt" <= NOW()
      OR "RateLimitBucket"."attempts" < ${limit}
    RETURNING "attempts", "windowExpiresAt"
  `;

  if (!rows[0]) {
    const bucket = await prisma.rateLimitBucket.findUnique({
      where: { keyHash },
      select: { windowExpiresAt: true },
    });
    const retryAfterSeconds = bucket
      ? Math.max(1, Math.ceil((bucket.windowExpiresAt.getTime() - Date.now()) / 1000))
      : Math.ceil(windowMs / 1000);
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}
