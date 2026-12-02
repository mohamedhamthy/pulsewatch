import { apiAuthError, apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { notificationPreferenceSchema } from "@/lib/validation/incident";

function emailProviderConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_PORT && process.env.SMTP_SECURE && process.env.SMTP_USER && process.env.SMTP_PASSWORD && process.env.SMTP_FROM);
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return apiAuthError("unauthenticated");
  const preferences = await prisma.notificationPreference.upsert({
    where: { userId: user.id },
    create: { userId: user.id },
    update: {},
    select: { emailEnabled: true, inAppEnabled: true, incidentAlerts: true, recoveryAlerts: true },
  });
  return apiSuccess({ ...preferences, emailProviderConfigured: emailProviderConfigured() });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return apiAuthError("unauthenticated");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
  const parsed = notificationPreferenceSchema.safeParse(body);
  if (!parsed.success) return apiError(422, "VALIDATION_ERROR", "Notification preferences are invalid.");
  const preferences = await prisma.notificationPreference.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...parsed.data },
    update: parsed.data,
    select: { emailEnabled: true, inAppEnabled: true, incidentAlerts: true, recoveryAlerts: true },
  });
  return apiSuccess({ ...preferences, emailProviderConfigured: emailProviderConfigured() });
}
