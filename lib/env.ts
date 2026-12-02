import { z } from "zod";

const serverEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  AUTH_SECRET: z.string().min(32),
  MONITOR_HEADERS_KEY: z.string().min(32),
  AUTH_URL: z.string().url().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional(),
  SMTP_SECURE: z.enum(["true", "false"]).optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().email().optional(),
});

export type ServerEnvironment = z.infer<typeof serverEnvSchema>;

export function getServerEnvironment(): ServerEnvironment {
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Server environment configuration is invalid: ${fields}`);
  }

  const smtpValues = [
    parsed.data.SMTP_HOST,
    parsed.data.SMTP_PORT,
    parsed.data.SMTP_SECURE,
    parsed.data.SMTP_USER,
    parsed.data.SMTP_PASSWORD,
    parsed.data.SMTP_FROM,
  ];
  if (smtpValues.some(Boolean) && smtpValues.some((value) => !value)) {
    throw new Error("SMTP configuration is incomplete. Configure all SMTP_* variables.");
  }

  return parsed.data;
}

export function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must be set to a random value of at least 32 characters.");
  }
  return secret;
}

export function getMonitorHeadersKey(): string {
  const secret = process.env.MONITOR_HEADERS_KEY;
  if (!secret || secret.length < 32) {
    throw new Error("MONITOR_HEADERS_KEY must be set to a random value of at least 32 characters.");
  }
  return secret;
}
