import { apiAuthError, apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/authz";
import { prisma } from "@/lib/prisma";

type RouteParams = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteParams) {
  const user = await getCurrentUser();
  if (!user) return apiAuthError("unauthenticated");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
  if (!body || typeof body !== "object" || !("read" in body) || typeof body.read !== "boolean") {
    return apiError(422, "VALIDATION_ERROR", "Set read to true or false.");
  }
  const { id } = await params;
  const updated = await prisma.notification.updateMany({
    where: { id, userId: user.id, inAppVisible: true },
    data: { readAt: body.read ? new Date() : null },
  });
  if (!updated.count) return apiError(404, "NOT_FOUND", "Notification not found.");
  return apiSuccess({ id, read: body.read });
}
