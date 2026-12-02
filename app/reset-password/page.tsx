import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth-forms";

type ResetPasswordProps = { searchParams: Promise<{ token?: string | string[] }> };

export default function ResetPasswordPage({ searchParams }: ResetPasswordProps) {
  return <Suspense fallback={<main className="min-h-screen bg-[var(--background)]" />}><ResetPasswordContent searchParams={searchParams} /></Suspense>;
}

async function ResetPasswordContent({ searchParams }: ResetPasswordProps) {
  const { token = "" } = await searchParams;
  return <ResetPasswordForm token={Array.isArray(token) ? token[0] ?? "" : token} />;
}
