import type { Job } from "bullmq";
import { prisma } from "../lib/prisma";
import { createNotificationEmailProvider } from "../lib/notification-provider";
import { logger } from "./logger";
import { shouldRetryEmail } from "../lib/notification-idempotency";

export type NotificationEmailJob = { notificationId: string };

export function createNotificationEmailProcessor() {
  const provider = createNotificationEmailProvider();
  return async (job: Job<NotificationEmailJob>) => {
    const { notificationId } = job.data;
    const claim = await prisma.notification.updateMany({
      where: { id: notificationId, emailStatus: "Pending" },
      data: {
        emailStatus: "Processing",
        emailProcessingAt: new Date(),
        emailAttempts: { increment: 1 },
      },
    });
    if (!claim.count) return { skipped: true };

    const notification = await prisma.notification.findUnique({
      where: { id: notificationId },
      select: {
        id: true,
        title: true,
        message: true,
        user: { select: { name: true, email: true, emailVerified: true } },
      },
    });
    if (!notification || !notification.user.emailVerified) {
      await prisma.notification.update({
        where: { id: notificationId },
        data: { emailStatus: "Failed", emailProcessingAt: null },
      });
      return { delivered: false, reason: "recipient-unavailable" };
    }
    if (!provider) {
      await prisma.notification.update({
        where: { id: notificationId },
        data: { emailStatus: "Failed", emailProcessingAt: null },
      });
      logger.warn("notification.email.unconfigured", { notificationId });
      return { delivered: false, reason: "provider-unconfigured" };
    }

    try {
      const receipt = await provider.send({
        id: notification.id,
        to: notification.user.email,
        name: notification.user.name,
        title: notification.title,
        message: notification.message,
      });
      await prisma.notification.update({
        where: { id: notificationId },
        data: { emailStatus: "Delivered", emailProcessingAt: null, emailSentAt: new Date() },
      });
      logger.info("notification.email.accepted", { notificationId, messageId: receipt.messageId });
      return { delivered: true };
    } catch (error) {
      const maxAttempts = job.opts.attempts ?? 5;
      const retrying = shouldRetryEmail(job.attemptsMade, maxAttempts);
      await prisma.notification.update({
        where: { id: notificationId },
        data: { emailStatus: retrying ? "Pending" : "Failed", emailProcessingAt: null },
      });
      logger.warn("notification.email.failed", {
        notificationId,
        attempt: job.attemptsMade + 1,
        retrying,
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      throw new Error("Notification email delivery failed.");
    }
  };
}
