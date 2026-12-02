import Link from "next/link";
export default function DocsPage() {
  return <main className="min-h-screen bg-[#090b0f] px-5 py-20 text-white"><div className="mx-auto max-w-4xl"><Link href="/" className="text-sm text-zinc-400">← PulseWatch</Link><h1 className="mt-10 text-5xl font-semibold tracking-tight">Documentation</h1><div className="mt-12 space-y-3">{["Getting started","Adding a monitor","Managing incidents","Public status pages"].map((item) => <div key={item} className="rounded-lg border border-white/10 px-5 py-4 text-sm">{item}</div>)}</div></div></main>;
}
