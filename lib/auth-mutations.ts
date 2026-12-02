import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { hash } from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { sendAuthEmail } from "@/lib/auth-email";
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  emailSchemaForRecovery,
  passwordResetSchema,
  registrationSchema,
  verificationTokenSchema,
} from "@/lib/validation/auth";

const tokenDigest = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");
const appUrl = () => {
  const url = process.env.AUTH_URL ?? (process.env.NODE_ENV === "production" ? "" : "http://localhost:3000");
  if (!url) throw new Error("AUTH_URL must be configured for authentication links.");
  return url.replace(/\/$/, "");
};

function slugify(value: string) {
  const base = value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return `${base || "workspace"}-${randomBytes(4).toString("hex")}`;
}

export async function registerAccount(input: unknown) {
  const parsed = registrationSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid registration details." };
  const inputData = parsed.data;
  const limited = await consumeRateLimit("register", inputData.email, 5, 60 * 60 * 1000);
  if (!limited.allowed) return { ok: false as const, error: "Too many registration attempts. Try again later." };

  const passwordHash = await hash(inputData.password, 12);
  const token = newToken();
  const expires = new Date(Date.now() + 60 * 60 * 1000);
  const user = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: { name: inputData.name, email: inputData.email, passwordHash },
      select: { id: true, email: true, name: true },
    });
    const team = await tx.team.create({
      data: {
        name: inputData.workspaceName,
        slug: slugify(inputData.workspaceName),
        members: { create: { userId: createdUser.id, role: "Owner" } },
      },
      select: { id: true },
    });
    await tx.notificationPreference.create({ data: { userId: createdUser.id } });
    await tx.verificationToken.create({
      data: { identifier: createdUser.email, token: tokenDigest(token), expires },
    });
    await tx.auditLog.create({
      data: { teamId: team.id, actorId: createdUser.id, action: "user.registered", targetType: "User", targetId: createdUser.id },
    });
    return createdUser;
  });

  try {
    await sendAuthEmail(
      user.email,
      "Verify your PulseWatch account",
      `Hello ${user.name},\n\nVerify your email address by opening this link:\n${appUrl()}/verify-email?token=${encodeURIComponent(token)}\n\nThis link expires in one hour.`,
    );
    return { ok: true as const, message: "Account created. Check your email to verify your address before logging in." };
  } catch (error) {
    console.error("Verification email delivery failed.", error);
    return {
      ok: true as const,
      message: "Your account was created, but the verification email could not be sent. Configure SMTP and request a new verification email.",
    };
  }
}

export async function verifyEmail(input: unknown) {
  const parsed = verificationTokenSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, message: "This verification link is invalid or expired." };
  const token = tokenDigest(parsed.data);
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const record = await tx.verificationToken.findFirst({
      where: { token, expires: { gt: now }, identifier: { not: { startsWith: "password-reset:" } } },
      select: { identifier: true },
    });
    if (!record) return { ok: false as const, message: "This verification link is invalid or expired." };
    const deleted = await tx.verificationToken.deleteMany({ where: { token, expires: { gt: now } } });
    if (deleted.count !== 1) return { ok: false as const, message: "This verification link has already been used." };
    const user = await tx.user.update({
      where: { email: record.identifier },
      data: { emailVerified: now },
      select: { id: true, email: true },
    });
    await tx.auditLog.create({ data: { actorId: user.id, action: "user.email_verified", targetType: "User", targetId: user.id } });
    return { ok: true as const, message: "Email verified. You can now sign in." };
  });
}

export async function resendVerificationEmail(input: unknown) {
  const parsed = emailSchemaForRecovery.safeParse(input);
  if (!parsed.success) return { ok: true as const, message: "If the account needs verification, an email will be sent." };
  const limited = await consumeRateLimit("verify-email", parsed.data.email, 3, 60 * 60 * 1000);
  if (!limited.allowed) return { ok: true as const, message: "If the account needs verification, an email will be sent." };
  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    select: { id: true, name: true, email: true, emailVerified: true },
  });
  if (!user || user.emailVerified) return { ok: true as const, message: "If the account needs verification, an email will be sent." };

  const token = newToken();
  await prisma.verificationToken.create({
    data: { identifier: user.email, token: tokenDigest(token), expires: new Date(Date.now() + 60 * 60 * 1000) },
  });
  await sendAuthEmail(
    user.email,
    "Verify your PulseWatch account",
    `Hello ${user.name},\n\nVerify your email address:\n${appUrl()}/verify-email?token=${encodeURIComponent(token)}\n\nThis link expires in one hour.`,
  );
  return { ok: true as const, message: "If the account needs verification, an email will be sent." };
}

export async function requestPasswordReset(input: unknown) {
  const parsed = emailSchemaForRecovery.safeParse(input);
  if (!parsed.success) return { ok: true as const, message: "If an account exists for that address, a reset link will be sent." };
  const limited = await consumeRateLimit("password-reset", parsed.data.email, 3, 60 * 60 * 1000);
  if (!limited.allowed) return { ok: true as const, message: "If an account exists for that address, a reset link will be sent." };
  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    select: { id: true, email: true, name: true },
  });
  if (!user) return { ok: true as const, message: "If an account exists for that address, a reset link will be sent." };

  const token = newToken();
  await prisma.verificationToken.create({
    data: { identifier: `password-reset:${user.id}`, token: tokenDigest(token), expires: new Date(Date.now() + 60 * 60 * 1000) },
  });
  try {
    await sendAuthEmail(
      user.email,
      "Reset your PulseWatch password",
      `Hello ${user.name},\n\nReset your password using this link:\n${appUrl()}/reset-password?token=${encodeURIComponent(token)}\n\nThis link expires in one hour.`,
    );
  } catch (error) {
    console.error("Password reset email delivery failed.", error);
  }
  return { ok: true as const, message: "If an account exists for that address, a reset link will be sent." };
}

export async function resetPassword(input: unknown) {
  const parsed = passwordResetSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, message: "The password or reset token is invalid." };
  const limited = await consumeRateLimit("password-reset-complete", tokenDigest(parsed.data.token), 5, 60 * 60 * 1000);
  if (!limited.allowed) return { ok: false as const, message: "Too many reset attempts. Request a new link." };
  const digest = tokenDigest(parsed.data.token);
  const passwordHash = await hash(parsed.data.password, 12);
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const record = await tx.verificationToken.findFirst({
      where: { token: digest, identifier: { startsWith: "password-reset:" }, expires: { gt: now } },
      select: { identifier: true },
    });
    if (!record) return { ok: false as const, message: "The password reset link is invalid or expired." };
    const deleted = await tx.verificationToken.deleteMany({ where: { token: digest, expires: { gt: now } } });
    if (deleted.count !== 1) return { ok: false as const, message: "This password reset link has already been used." };
    const userId = record.identifier.slice("password-reset:".length);
    await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    await tx.session.deleteMany({ where: { userId } });
    await tx.auditLog.create({ data: { actorId: userId, action: "user.password_reset", targetType: "User", targetId: userId } });
    return { ok: true as const, message: "Password updated. Please sign in with your new password." };
  });
}
