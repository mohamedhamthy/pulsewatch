import { apiAuthError, apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const querySchema = z.object({
  filter: z.enum(["All", "Unread", "Incident", "Recovery", "Monitor"]).default("All"),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return apiAuthError("unauthenticated");
  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return apiError(400, "INVALID_QUERY", "Notification filters are invalid.");
  const { filter, limit } = parsed.data;
  const where = {
    userId: user.id,
    inAppVisible: true,
    ...(filter === "Unread" ? { readAt: null } : {}),
    ...(filter !== "All" && filter !== "Unread" ? { type: filter } : {}),
  };
  const [notifications, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        title: true,
        message: true,
        type: true,
        incidentId: true,
        createdAt: true,
        readAt: true,
        emailStatus: true,
      },
    }),
    prisma.notification.count({ where: { userId: user.id, inAppVisible: true, readAt: null } }),
  ]);
  return apiSuccess({ notifications, unreadCount });
}
