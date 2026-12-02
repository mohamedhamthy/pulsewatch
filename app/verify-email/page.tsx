import { Suspense } from "react";
import { VerifyEmailForm } from "@/components/auth-forms";

type VerifyEmailProps = { searchParams: Promise<{ token?: string | string[] }> };

export default function VerifyEmailPage({ searchParams }: VerifyEmailProps) {
  return <Suspense fallback={<main className="min-h-screen bg-[var(--background)]" />}><VerifyEmailContent searchParams={searchParams} /></Suspense>;
}

async function VerifyEmailContent({ searchParams }: VerifyEmailProps) {
  const { token } = await searchParams;
  return <VerifyEmailForm token={Array.isArray(token) ? token[0] : token} />;
}
