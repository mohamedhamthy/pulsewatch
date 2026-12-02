import nodemailer from "nodemailer";
import { getServerEnvironment } from "./env";

export type NotificationEmail = {
  id: string;
  to: string;
  name: string;
  title: string;
  message: string;
};

export interface NotificationEmailProvider {
  send(notification: NotificationEmail): Promise<{ messageId: string }>;
}

export function createNotificationEmailProvider(): NotificationEmailProvider | null {
  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, SMTP_FROM } = getServerEnvironment();
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_SECURE || !SMTP_USER || !SMTP_PASSWORD || !SMTP_FROM) return null;
  const port = SMTP_PORT;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("SMTP_PORT must be a valid port.");
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: SMTP_SECURE === "true",
    requireTLS: SMTP_SECURE !== "true",
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
    tls: { minVersion: "TLSv1.2" },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 30000,
  });
  return {
    async send(notification) {
      const info = await transport.sendMail({
        from: { address: SMTP_FROM, name: "PulseWatch" },
        to: [{ address: notification.to }],
        subject: notification.title.replace(/[\r\n]/g, " ").slice(0, 200),
        text: `${notification.message}\n\nPulseWatch notification for ${notification.name}.`,
        messageId: `<pulsewatch-notification-${notification.id}@pulsewatch>`,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      const accepted = info.accepted.some((recipient) =>
        (typeof recipient === "string" ? recipient : recipient.address).toLowerCase() === notification.to.toLowerCase(),
      );
      if (!accepted) throw new Error("The email provider did not accept the notification recipient.");
      return { messageId: info.messageId };
    },
  };
}
