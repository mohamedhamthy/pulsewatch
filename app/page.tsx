import Link from "next/link";
import { Activity } from "lucide-react";

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#090b0f] text-white">
      <nav className="mx-auto flex h-16 max-w-6xl items-center px-5">
        <Link href="/" className="flex items-center gap-2.5 font-bold"><span className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white text-[#090b0f]"><Activity size={17} /></span>PulseWatch</Link>
        <div className="ml-auto hidden items-center gap-6 text-sm text-zinc-400 md:flex"><Link href="/features" className="hover:text-white">Features</Link><Link href="/pricing" className="hover:text-white">Pricing</Link><Link href="/docs" className="hover:text-white">Docs</Link></div>
        <Link href="/login" className="ml-6 text-sm text-zinc-300 hover:text-white">Log in</Link>
        <Link href="/dashboard" className="ml-4 rounded-lg bg-white px-3.5 py-2 text-sm font-semibold text-black">Open dashboard</Link>
      </nav>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-20 md:grid-cols-[1fr_520px] md:pt-28">
        <div>
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-zinc-300"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Monitoring your stack, around the clock</div>
          <h1 className="max-w-xl text-5xl font-semibold leading-[1.05] tracking-[-0.04em] md:text-6xl">Know when it breaks.<br /><span className="text-zinc-500">Before users do.</span></h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-zinc-400">Website and API monitoring with fast alerts, clear incident timelines, and public status pages.</p>
          <div className="mt-8 flex flex-wrap gap-3"><Link href="/dashboard" className="rounded-lg bg-white px-5 py-3 text-sm font-semibold text-black">Start monitoring</Link><Link href="/features" className="rounded-lg border border-white/12 px-5 py-3 text-sm font-semibold text-zinc-200">Explore features</Link></div>
        </div>
        <div className="relative">
          <div className="absolute -inset-8 rounded-full bg-violet-600/10 blur-3xl" />
          <div className="relative rounded-xl border border-white/10 bg-[#111318] p-4 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-white/[0.07] pb-3"><div className="flex gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-white/10" /><span className="h-2.5 w-2.5 rounded-full bg-white/10" /><span className="h-2.5 w-2.5 rounded-full bg-white/10" /></div><span className="text-[10px] text-zinc-500">DEMO STATUS</span></div>
            {[["Production API","Operational","184 ms"],["Marketing site","Operational","226 ms"],["Web application","Operational","291 ms"]].map((row) => <div key={row[0]} className="flex h-14 items-center border-b border-white/[0.06] last:border-0"><span className="mr-3 h-2 w-2 rounded-full bg-emerald-400" /><div className="flex-1"><div className="text-xs font-medium">{row[0]}</div><div className="mt-1 text-[10px] text-zinc-500">{row[1]}</div></div><div className="text-xs text-zinc-400">{row[2]}</div></div>)}
          </div>
        </div>
      </section>
    </main>
  );
}
