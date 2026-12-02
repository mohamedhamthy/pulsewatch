import Link from "next/link";
export default function FeaturesPage() {
  const features = ["HTTP & HTTPS checks", "Real-time alerts", "Incident timelines", "Public status pages", "Team collaboration", "Performance analytics"];
  return <main className="min-h-screen bg-[#090b0f] px-5 py-20 text-white"><div className="mx-auto max-w-5xl"><Link href="/" className="text-sm text-zinc-400">← PulseWatch</Link><h1 className="mt-10 text-5xl font-semibold tracking-tight">Built for reliable teams.</h1><div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{features.map((feature) => <div key={feature} className="rounded-xl border border-white/10 bg-white/[0.03] p-6"><h2 className="text-base font-semibold">{feature}</h2><p className="mt-2 text-sm leading-6 text-zinc-500">A focused workflow for fast, informed operational response.</p></div>)}</div></div></main>;
}
