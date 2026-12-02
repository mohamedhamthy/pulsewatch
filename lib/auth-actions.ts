"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import {
  registerAccount,
  requestPasswordReset,
  resetPassword,
  resendVerificationEmail,
  verifyEmail,
} from "@/lib/auth-mutations";
import { loginSchema, passwordResetSchema, emailSchemaForRecovery, verificationTokenSchema } from "@/lib/validation/auth";

export type AuthActionState = { message?: string; error?: string; success?: boolean };

export async function loginAction(_previous: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: "Enter a valid email address and password." };
  try {
    await signIn("credentials", { ...parsed.data, redirectTo: "/dashboard" });
    return { success: true };
  } catch (error) {
    if (error instanceof AuthError && error.type === "CredentialsSignin") {
      return { error: "Email/password is incorrect or the email address is not verified." };
    }
    throw error;
  }
}

export async function registerAction(_previous: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const result = await registerAccount({
    name: formData.get("name"),
    email: formData.get("email"),
    workspaceName: formData.get("workspaceName"),
    password: formData.get("password"),
  });
  return result.ok ? { success: true, message: result.message } : { error: result.error };
}

export async function requestPasswordResetAction(_previous: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = emailSchemaForRecovery.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { error: "Enter a valid email address." };
  const result = await requestPasswordReset(parsed.data);
  return { success: true, message: result.message };
}

export async function resetPasswordAction(_previous: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = passwordResetSchema.safeParse({ token: formData.get("token"), password: formData.get("password") });
  if (!parsed.success) return { error: "Use a password of at least 12 characters and a valid reset link." };
  const result = await resetPassword(parsed.data);
  return result.ok ? { success: true, message: result.message } : { error: result.message };
}

export async function verifyEmailAction(_previous: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const token = verificationTokenSchema.safeParse(formData.get("token"));
  if (!token.success) return { error: "This verification link is invalid or expired." };
  const result = await verifyEmail(token.data);
  return result.ok ? { success: true, message: result.message } : { error: result.message };
}

export async function resendVerificationEmailAction(_previous: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = emailSchemaForRecovery.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { error: "Enter a valid email address." };
  try {
    const result = await resendVerificationEmail(parsed.data);
    return { success: true, message: result.message };
  } catch (error) {
    console.error("Verification email request failed.", error);
    return { error: "The verification email could not be sent. Check SMTP configuration and try again." };
  }
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
