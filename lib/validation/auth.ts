import { z } from "zod";

const emailSchema = z.string().trim().email().max(254).transform((email) => email.toLowerCase());
const passwordSchema = z.string().min(12).max(72);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(72),
});

export const registrationSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: emailSchema,
  workspaceName: z.string().trim().min(2).max(100),
  password: passwordSchema,
});

export const passwordResetSchema = z.object({
  token: z.string().min(32).max(256),
  password: passwordSchema,
});

export const emailSchemaForRecovery = z.object({ email: emailSchema });

export const verificationTokenSchema = z.string().min(32).max(256);
