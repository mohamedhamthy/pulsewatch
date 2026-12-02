import { Suspense } from "react";
import { PublicStatusPage } from "@/components/public-status-page";

export default function PublicStatusRoute({ params }: { params: Promise<{ slug: string }> }) {
  return <Suspense fallback={<main className="min-h-screen bg-[#f7f8fa]" />}><StatusPage params={params} /></Suspense>;
}

async function StatusPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <PublicStatusPage slug={slug} />;
}
