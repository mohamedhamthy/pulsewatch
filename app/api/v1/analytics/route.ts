import { Prisma } from "@prisma/client";
import { z } from "zod";
import { apiAuthError, apiError } from "@/lib/api-response";
import { requireDefaultTeamAccess } from "@/lib/authz";
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  checkUptimePercent,
  createTimeBuckets,
  downtimeMilliseconds,
  rangeStart,
  type AnalyticsRange,
  type DowntimeInterval,
} from "@/lib/analytics";
import { prisma } from "@/lib/prisma";

const querySchema = z.object({
  range: z.enum(["24h", "7d", "30d", "90d"]).default("7d"),
  monitorId: z.string().min(1).max(128).optional(),
});

type SummaryRow = {
  checks24h: bigint;
  successes24h: bigint;
  checks7d: bigint;
  successes7d: bigint;
  checks30d: bigint;
  successes30d: bigint;
  checks90d: bigint;
  successes90d: bigint;
  checksRange: bigint;
  successesRange: bigint;
  averageResponseMs: number | null;
  minimumResponseMs: number | null;
  maximumResponseMs: number | null;
};

type MonitorRow = {
  id: string;
  name: string;
  status: string;
  checks: bigint;
  successes: bigint;
  averageResponseMs: number | null;
};

type BucketRow = {
  bucket: Date;
  checks: bigint;
  successes: bigint;
  averageResponseMs: number | null;
};

function countValue(value: bigint) {
  return Number(value);
}

const durations: Record<AnalyticsRange, number> = {
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
  "90d": 90 * 24 * 60 * 60 * 1000,
};

export async function GET(request: Request) {
  const access = await requireDefaultTeamAccess();
  if (!access.ok) return apiAuthError(access.reason);
  const limited = await consumeRateLimit("analytics", access.user.id, 120, 60 * 1000);
  if (!limited.allowed) return apiError(429, "RATE_LIMITED", "Analytics is being requested too frequently. Try again shortly.");

  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return apiError(400, "INVALID_QUERY", "Analytics filters are invalid.");

  const now = new Date();
  const { range, monitorId } = parsed.data;
  const start = rangeStart(range, now);
  const ninetyDaysAgo = new Date(now.getTime() - durations["90d"]);
  const monitorFilter = monitorId ? Prisma.sql`AND m."id" = ${monitorId}` : Prisma.empty;
  const monitorCheckFilter = monitorId ? Prisma.sql`AND c."monitorId" = ${monitorId}` : Prisma.empty;

  const monitorOptions = await prisma.monitor.findMany({
    where: { teamId: access.membership.teamId },
    select: { id: true, name: true, status: true },
    orderBy: { name: "asc" },
  });
  if (monitorId && !monitorOptions.some((monitor) => monitor.id === monitorId)) return apiError(404, "NOT_FOUND", "Monitor not found.");

  const [summaryRows, monitorRows, rawBuckets, incidents] = await Promise.all([
    prisma.$queryRaw<SummaryRow[]>(Prisma.sql`
      SELECT
        COUNT(c."id") FILTER (WHERE c."checkedAt" >= ${new Date(now.getTime() - durations["24h"])}) AS "checks24h",
        COUNT(c."id") FILTER (WHERE c."checkedAt" >= ${new Date(now.getTime() - durations["24h"])} AND c."success") AS "successes24h",
        COUNT(c."id") FILTER (WHERE c."checkedAt" >= ${new Date(now.getTime() - durations["7d"])}) AS "checks7d",
        COUNT(c."id") FILTER (WHERE c."checkedAt" >= ${new Date(now.getTime() - durations["7d"])} AND c."success") AS "successes7d",
        COUNT(c."id") FILTER (WHERE c."checkedAt" >= ${new Date(now.getTime() - durations["30d"])}) AS "checks30d",
        COUNT(c."id") FILTER (WHERE c."checkedAt" >= ${new Date(now.getTime() - durations["30d"])} AND c."success") AS "successes30d",
        COUNT(c."id") FILTER (WHERE c."checkedAt" >= ${ninetyDaysAgo}) AS "checks90d",
        COUNT(c."id") FILTER (WHERE c."checkedAt" >= ${ninetyDaysAgo} AND c."success") AS "successes90d",
        COUNT(c."id") FILTER (WHERE c."checkedAt" >= ${start}) AS "checksRange",
        COUNT(c."id") FILTER (WHERE c."checkedAt" >= ${start} AND c."success") AS "successesRange",
        AVG(c."responseTimeMs") FILTER (WHERE c."checkedAt" >= ${start})::float8 AS "averageResponseMs",
        MIN(c."responseTimeMs") FILTER (WHERE c."checkedAt" >= ${start}) AS "minimumResponseMs",
        MAX(c."responseTimeMs") FILTER (WHERE c."checkedAt" >= ${start}) AS "maximumResponseMs"
      FROM "Monitor" m
      LEFT JOIN "MonitorCheck" c
        ON c."monitorId" = m."id"
        AND c."checkedAt" >= ${ninetyDaysAgo}
        AND c."checkedAt" < ${now}
      WHERE m."teamId" = ${access.membership.teamId}
      ${monitorFilter}
    `),
    prisma.$queryRaw<MonitorRow[]>(Prisma.sql`
      SELECT
        m."id",
        m."name",
        m."status"::text AS "status",
        COUNT(c."id") AS "checks",
        COUNT(c."id") FILTER (WHERE c."success") AS "successes",
        AVG(c."responseTimeMs")::float8 AS "averageResponseMs"
      FROM "Monitor" m
      LEFT JOIN "MonitorCheck" c
        ON c."monitorId" = m."id"
        AND c."checkedAt" >= ${start}
        AND c."checkedAt" < ${now}
      WHERE m."teamId" = ${access.membership.teamId}
      ${monitorFilter}
      GROUP BY m."id", m."name", m."status"
      ORDER BY m."name" ASC
    `),
    prisma.$queryRaw<BucketRow[]>(Prisma.sql`
      SELECT
        date_trunc(${range === "24h" ? "hour" : "day"}, c."checkedAt" AT TIME ZONE 'UTC', 'UTC') AS "bucket",
        COUNT(*) AS "checks",
        COUNT(*) FILTER (WHERE c."success") AS "successes",
        AVG(c."responseTimeMs")::float8 AS "averageResponseMs"
      FROM "MonitorCheck" c
      INNER JOIN "Monitor" m ON m."id" = c."monitorId"
      WHERE m."teamId" = ${access.membership.teamId}
        AND c."checkedAt" >= ${start}
        AND c."checkedAt" < ${now}
      ${monitorCheckFilter}
      GROUP BY "bucket"
      ORDER BY "bucket" ASC
    `),
    prisma.incident.findMany({
      where: {
        teamId: access.membership.teamId,
        startedAt: { lt: now },
        OR: [{ resolvedAt: null }, { resolvedAt: { gt: start } }],
        ...(monitorId ? { monitorId } : {}),
      },
      select: { monitorId: true, startedAt: true, resolvedAt: true, status: true, severity: true },
    }),
  ]);

  const summary = summaryRows[0];
  if (!summary) return apiError(500, "ANALYTICS_UNAVAILABLE", "Analytics could not be calculated.");
  const rangeCounts = {
    "24h": { checks: countValue(summary.checks24h), successfulChecks: countValue(summary.successes24h) },
    "7d": { checks: countValue(summary.checks7d), successfulChecks: countValue(summary.successes7d) },
    "30d": { checks: countValue(summary.checks30d), successfulChecks: countValue(summary.successes30d) },
    "90d": { checks: countValue(summary.checks90d), successfulChecks: countValue(summary.successes90d) },
  };
  const downtimeIntervals: DowntimeInterval[] = incidents.flatMap((incident) => incident.monitorId ? [{
    monitorId: incident.monitorId,
    start: incident.startedAt,
    end: incident.resolvedAt ?? now,
  }] : []);
  const buckets = createTimeBuckets(start, now, range === "24h");
  const recordedBuckets = new Map(rawBuckets.map((item) => [item.bucket.toISOString(), item]));
  const timeline = buckets.map(({ start: bucketStart, end: bucketEnd }) => {
    const recorded = recordedBuckets.get(bucketStart.toISOString());
    const overlapStart = new Date(Math.max(start.getTime(), bucketStart.getTime()));
    const overlapEnd = new Date(Math.min(now.getTime(), bucketEnd.getTime()));
    const incidentCount = incidents.filter((incident) =>
      incident.startedAt >= overlapStart && incident.startedAt < overlapEnd
    ).length;
    return {
      bucket: bucketStart.toISOString(),
      checks: recorded ? countValue(recorded.checks) : 0,
      successfulChecks: recorded ? countValue(recorded.successes) : 0,
      uptimePercent: recorded ? checkUptimePercent(countValue(recorded.checks), countValue(recorded.successes)) : null,
      averageResponseMs: recorded?.averageResponseMs ?? null,
      downtimeMinutes: downtimeMilliseconds(downtimeIntervals, overlapStart, overlapEnd) / 60_000,
      incidentCount,
    };
  });

  return Response.json({
    data: {
      range,
      generatedAt: now.toISOString(),
      monitorOptions,
      rangeUptime: Object.fromEntries(
        Object.entries(rangeCounts).map(([key, counts]) => [
          key,
          { ...counts, uptimePercent: checkUptimePercent(counts.checks, counts.successfulChecks) },
        ]),
      ),
      summary: {
        checks: countValue(summary.checksRange),
        successfulChecks: countValue(summary.successesRange),
        uptimePercent: checkUptimePercent(countValue(summary.checksRange), countValue(summary.successesRange)),
        averageResponseMs: summary.averageResponseMs,
        minimumResponseMs: summary.minimumResponseMs,
        maximumResponseMs: summary.maximumResponseMs,
        downtimeMinutes: downtimeMilliseconds(downtimeIntervals, start, now) / 60_000,
        incidentCount: incidents.filter((incident) => incident.startedAt >= start && incident.startedAt < now).length,
        activeIncidentCount: incidents.filter((incident) => incident.status !== "Resolved").length,
      },
      monitors: monitorRows.map((monitor) => {
        const checks = countValue(monitor.checks);
        const successes = countValue(monitor.successes);
        return { ...monitor, checks, successes, uptimePercent: checkUptimePercent(checks, successes) };
      }),
      timeline,
    },
  }, { headers: { "Cache-Control": "private, no-store" } });
}
