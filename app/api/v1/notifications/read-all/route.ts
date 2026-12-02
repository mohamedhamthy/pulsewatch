import { apiAuthError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/authz";
import { prisma } from "@/lib/prisma";

export async function POST() {
  const user = await getCurrentUser();
  if (!user) return apiAuthError("unauthenticated");
  const result = await prisma.notification.updateMany({
    where: { userId: user.id, inAppVisible: true, readAt: null },
    data: { readAt: new Date() },
  });
  return apiSuccess({ markedRead: result.count });
}
