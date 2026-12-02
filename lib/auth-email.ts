import "server-only";
import nodemailer from "nodemailer";
import { getServerEnvironment } from "@/lib/env";

export async function sendAuthEmail(to: string, subject: string, text: string) {
  const env = getServerEnvironment();
  if (!env.SMTP_HOST || !env.SMTP_PORT || !env.SMTP_USER || !env.SMTP_PASSWORD || !env.SMTP_FROM) {
    throw new Error("SMTP is not configured. Set all SMTP_* environment variables to send authentication email.");
  }

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE === "true",
    requireTLS: env.SMTP_SECURE !== "true",
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
    tls: { minVersion: "TLSv1.2" },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 30000,
  });
  await transporter.sendMail({
    from: { address: env.SMTP_FROM, name: "PulseWatch" },
    to: [{ address: to }],
    subject: subject.replace(/[\r\n]/g, " ").slice(0, 200),
    text,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
}
