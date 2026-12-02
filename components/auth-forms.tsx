"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  loginAction,
  registerAction,
  requestPasswordResetAction,
  resetPasswordAction,
  verifyEmailAction,
  resendVerificationEmailAction,
  type AuthActionState,
} from "@/lib/auth-actions";

function Feedback({ state }: { state: AuthActionState }) {
  if (!state.error && !state.message) return null;
  return <p role={state.error ? "alert" : "status"} className={`mt-4 rounded-lg px-3 py-2 text-[12px] ${state.error ? "bg-red-500/10 text-red-500" : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"}`}>{state.error ?? state.message}</p>;
}

function AuthFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return <main className="grid min-h-screen place-items-center bg-[var(--background)] px-5 py-10 text-[var(--foreground)]"><section className="w-full max-w-sm"><Link href="/" className="mb-7 block text-center text-[15px] font-bold">PulseWatch</Link><div className="card p-6"><h1 className="text-xl font-semibold">{title}</h1>{children}</div></section></main>;
}

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, {});
  return <AuthFrame title="Welcome back"><form action={action} className="mt-5 space-y-4">
    <label className="block text-xs text-[var(--muted)]">Email<input name="email" type="email" autoComplete="email" required maxLength={254} className="field mt-2" /></label>
    <label className="block text-xs text-[var(--muted)]">Password<input name="password" type="password" autoComplete="current-password" required className="field mt-2" /></label>
    <Feedback state={state} />
    <button disabled={pending} className="mt-1 h-10 w-full rounded-lg bg-[var(--accent)] text-sm font-semibold text-white disabled:opacity-60">{pending ? "Signing in..." : "Log in"}</button>
  </form><div className="mt-4 flex justify-between text-xs text-[var(--muted)]"><Link href="/forgot-password">Forgot password?</Link><Link href="/verify-email">Resend verification</Link><Link href="/register">Create account</Link></div></AuthFrame>;
}

export function RegisterForm() {
  const [state, action, pending] = useActionState(registerAction, {});
  return <AuthFrame title="Create your account"><form action={action} className="mt-5 space-y-4">
    <label className="block text-xs text-[var(--muted)]">Name<input name="name" autoComplete="name" required maxLength={100} className="field mt-2" /></label>
    <label className="block text-xs text-[var(--muted)]">Workspace name<input name="workspaceName" required minLength={2} maxLength={100} className="field mt-2" /></label>
    <label className="block text-xs text-[var(--muted)]">Email<input name="email" type="email" autoComplete="email" required maxLength={254} className="field mt-2" /></label>
    <label className="block text-xs text-[var(--muted)]">Password<input name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={72} className="field mt-2" /><span className="mt-1 block">Use at least 12 characters.</span></label>
    <Feedback state={state} />
    <button disabled={pending || state.success} className="h-10 w-full rounded-lg bg-[var(--accent)] text-sm font-semibold text-white disabled:opacity-60">{pending ? "Creating account..." : state.success ? "Account created" : "Create account"}</button>
  </form><Link href="/login" className="mt-4 block text-center text-xs text-[var(--muted)]">Already have an account? Log in</Link></AuthFrame>;
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordResetAction, {});
  return <AuthFrame title="Reset password"><p className="mt-2 text-sm text-[var(--muted)]">Enter your address. If an account exists, we’ll send a reset link.</p><form action={action} className="mt-5 space-y-4"><label className="block text-xs text-[var(--muted)]">Email<input name="email" type="email" autoComplete="email" required className="field mt-2" /></label><Feedback state={state} /><button disabled={pending} className="h-10 w-full rounded-lg bg-[var(--accent)] text-sm font-semibold text-white disabled:opacity-60">{pending ? "Sending..." : "Send reset link"}</button></form><Link href="/login" className="mt-4 block text-center text-xs text-[var(--muted)]">Back to log in</Link></AuthFrame>;
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, {});
  return <AuthFrame title="Choose a new password"><form action={action} className="mt-5 space-y-4"><input type="hidden" name="token" value={token} /><label className="block text-xs text-[var(--muted)]">New password<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required className="field mt-2" /></label><Feedback state={state} /><button disabled={pending} className="h-10 w-full rounded-lg bg-[var(--accent)] text-sm font-semibold text-white disabled:opacity-60">{pending ? "Updating..." : "Update password"}</button></form>{state.success && <Link href="/login" className="mt-4 block text-center text-xs text-[var(--accent)]">Go to login</Link>}</AuthFrame>;
}

export function VerifyEmailForm({ token }: { token?: string }) {
  const [verifyState, verifyAction, verifyPending] = useActionState(verifyEmailAction, {});
  const [resendState, resendAction, resendPending] = useActionState(resendVerificationEmailAction, {});
  return <AuthFrame title="Verify your email">{token ? <form action={verifyAction} className="mt-5"><input type="hidden" name="token" value={token} /><Feedback state={verifyState} /><button disabled={verifyPending || verifyState.success} className="h-10 w-full rounded-lg bg-[var(--accent)] text-sm font-semibold text-white disabled:opacity-60">{verifyPending ? "Verifying..." : verifyState.success ? "Verified" : "Verify email"}</button>{verifyState.success && <Link href="/login" className="mt-4 block text-center text-xs text-[var(--accent)]">Continue to login</Link>}</form> : <form action={resendAction} className="mt-5 space-y-4"><p className="text-sm text-[var(--muted)]">Enter your email to request another verification link.</p><label className="block text-xs text-[var(--muted)]">Email<input name="email" type="email" required className="field mt-2" /></label><Feedback state={resendState} /><button disabled={resendPending} className="h-10 w-full rounded-lg bg-[var(--accent)] text-sm font-semibold text-white disabled:opacity-60">{resendPending ? "Sending..." : "Resend verification"}</button></form>}</AuthFrame>;
}
