import { apiAuthError, apiError, apiSuccess } from "@/lib/api-response";
import { requireDefaultTeamAccess } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { getRedisClient } from "@/lib/redis";
import { acquireMonitorLock, releaseMonitorLock } from "@/lib/monitor-lock";
import { consumeRateLimit } from "@/lib/rate-limit";
import { performMonitorCheck, persistMonitorCheck } from "@/lib/monitor-security";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteParams) {
  const access = await requireDefaultTeamAccess();
  if (!access.ok) return apiAuthError(access.reason);
  const { id } = await params;
  const searchParams = new URL(request.url).searchParams;
  const limitValue = Number(searchParams.get("limit") ?? 50);
  if (!Number.isInteger(limitValue) || limitValue < 1 || limitValue > 100) {
    return apiError(400, "INVALID_QUERY", "The limit must be an integer between 1 and 100.");
  }
  const monitor = await prisma.monitor.findFirst({
    where: { id, teamId: access.membership.teamId },
    select: { id: true },
  });
  if (!monitor) return apiError(404, "NOT_FOUND", "Monitor not found.");
  const checks = await prisma.monitorCheck.findMany({
    where: { monitorId: id },
    orderBy: { checkedAt: "desc" },
    take: limitValue,
    select: {
      id: true,
      checkedAt: true,
      success: true,
      statusCode: true,
      responseTimeMs: true,
      errorCode: true,
      errorDetails: true,
    },
  });
  return apiSuccess(checks);
}

export async function POST(_request: Request, { params }: RouteParams) {
  const access = await requireDefaultTeamAccess(["Owner", "Admin", "Member"]);
  if (!access.ok) return apiAuthError(access.reason);
  const limited = await consumeRateLimit("manual-monitor-check", access.user.id, 30, 60 * 1000);
  if (!limited.allowed) return apiError(429, "RATE_LIMITED", "Too many manual checks. Try again shortly.");
  const { id } = await params;
  const monitor = await prisma.monitor.findFirst({
    where: { id, teamId: access.membership.teamId },
  });
  if (!monitor) return apiError(404, "NOT_FOUND", "Monitor not found.");
  let redis;
  try {
    redis = getRedisClient();
    await redis.ping();
  } catch (error) {
    console.error("Redis is unavailable for monitor checking.", error);
    return apiError(503, "CHECK_SERVICE_UNAVAILABLE", "The check service is temporarily unavailable.");
  }
  const lockToken = await acquireMonitorLock(redis, id, monitor.timeoutMs + 30000);
  if (!lockToken) return apiError(409, "CHECK_IN_PROGRESS", "A check for this monitor is already in progress.");
  try {
    const result = await performMonitorCheck(monitor);
    const check = await persistMonitorCheck(id, result, monitor.status === "Paused");
    if (!check) return apiError(404, "NOT_FOUND", "Monitor was deleted before the check completed.");
    await prisma.auditLog.create({
      data: { teamId: access.membership.teamId, actorId: access.user.id, action: "monitor.checked_manually", targetType: "Monitor", targetId: id },
    });
    return apiSuccess({
      id: check.id,
      checkedAt: check.checkedAt,
      success: check.success,
      statusCode: check.statusCode,
      responseTimeMs: check.responseTimeMs,
      errorCode: check.errorCode,
      errorDetails: check.errorDetails,
    }, 201);
  } finally {
    await releaseMonitorLock(redis, id, lockToken);
  }
}
