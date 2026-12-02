import type { Prisma } from "@prisma/client";
import { createRealtimeOutbox } from "./realtime-events";
import { notificationEventKey } from "./notification-idempotency";

export type NotificationEvent = {
  teamId: string;
  incidentId: string;
  eventKey: string;
  type: "Incident" | "Recovery";
  title: string;
  message: string;
};

function emailProviderConfigured() {
  return Boolean(
    process.env.SMTP_HOST &&
    process.env.SMTP_PORT &&
    process.env.SMTP_SECURE &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASSWORD &&
    process.env.SMTP_FROM,
  );
}

export async function createTeamNotifications(tx: Prisma.TransactionClient, event: NotificationEvent) {
  const recipients = await tx.teamMember.findMany({
    where: { teamId: event.teamId, user: { emailVerified: { not: null } } },
    select: {
      userId: true,
      user: {
        select: {
          notificationPreference: {
            select: { inAppEnabled: true, emailEnabled: true, incidentAlerts: true, recoveryAlerts: true },
          },
        },
      },
    },
  });
  const emailConfigured = emailProviderConfigured();
  const accepted = recipients.flatMap((recipient) => {
    const preference = recipient.user.notificationPreference;
    const categoryEnabled = event.type === "Recovery"
      ? preference?.recoveryAlerts ?? true
      : preference?.incidentAlerts ?? true;
    if (!categoryEnabled) return [];
    const inAppVisible = preference?.inAppEnabled ?? true;
    const emailRequested = emailConfigured && (preference?.emailEnabled ?? false);
    if (!inAppVisible && !emailRequested) return [];
    return [{
      userId: recipient.userId,
      eventKey: notificationEventKey(event.eventKey, recipient.userId),
      type: event.type,
      title: event.title,
      message: event.message,
      inAppVisible,
      emailStatus: emailRequested ? "Pending" as const : "NotRequested" as const,
    }];
  });
  if (!accepted.length) return;

  await tx.notification.createMany({
    data: accepted.map((notification) => ({
      ...notification,
      teamId: event.teamId,
      incidentId: event.incidentId,
    })),
    skipDuplicates: true,
  });
  const persisted = await tx.notification.findMany({
    where: {
      userId: { in: accepted.map((item) => item.userId) },
      eventKey: { in: accepted.map((item) => item.eventKey) },
    },
    select: { id: true, userId: true, eventKey: true, type: true, title: true, message: true, createdAt: true, inAppVisible: true },
  });
  for (const notification of persisted) {
    if (!notification.inAppVisible) continue;
    await createRealtimeOutbox(tx, {
      dedupeKey: `notification-created:${notification.id}`,
      eventType: "notification:created",
      audienceType: "user",
      audienceId: notification.userId,
      payload: {
        id: notification.id,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        incidentId: event.incidentId,
        createdAt: notification.createdAt.toISOString(),
      },
    });
  }
}
