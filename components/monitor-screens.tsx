"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Activity, ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Edit3, MoreHorizontal, Pause, Play, Plus, Search, Trash2 } from "lucide-react";
import { ResponseChart, UptimeChart } from "@/components/dashboard-charts";
import { Button, ConfirmDialog, DemoNotice, Dialog, EmptyState, PageHeader, Select, Skeleton, StatusBadge, TableContainer, TextInput } from "@/components/demo-ui";
import { useDemoStore } from "@/lib/demo-store";
import type { Monitor } from "@/lib/types";

const pageSize = 5;

export function MonitorForm({ monitor, onSave, onClose }: { monitor?: Monitor; onSave: (monitor: Monitor) => void; onClose: () => void }) {
  const [name, setName] = useState(monitor?.name ?? "");
  const [url, setUrl] = useState(monitor?.url ?? "https://");
  const [method, setMethod] = useState<Monitor["method"]>(monitor?.method ?? "GET");
  const [type, setType] = useState<Monitor["type"]>(monitor?.type ?? "HTTPS");
  const [interval, setInterval] = useState(monitor?.interval ?? 60);
  const [error, setError] = useState("");

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedUrl = url.trim();
    try {
      const parsed = new URL(trimmedUrl);
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("protocol");
      if (!name.trim()) throw new Error("name");
    } catch {
      setError("Enter a monitor name and a valid HTTP or HTTPS URL.");
      return;
    }
    onSave({
      id: monitor?.id ?? `mon-${Date.now()}`,
      name: name.trim(), url: trimmedUrl, method, type,
      status: monitor?.status === "Paused" ? "Operational" : (monitor?.status ?? "Operational"),
      uptime: monitor?.uptime ?? 100, responseTime: monitor?.responseTime ?? 0,
      interval: Number(interval), lastChecked: monitor?.lastChecked ?? "Not checked yet",
      createdAt: monitor?.createdAt ?? new Date().toLocaleDateString(),
    });
  }

  return <form onSubmit={submit} className="space-y-4">
    <label className="block text-[12px] font-medium">Monitor name<TextInput required value={name} onChange={(event) => setName(event.target.value)} placeholder="Production API" className="mt-1.5 text-[13px]" /></label>
    <label className="block text-[12px] font-medium">URL<TextInput required type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com/health" className="mt-1.5 text-[13px]" /></label>
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="block text-[12px] font-medium">Method<select value={method} onChange={(event) => setMethod(event.target.value as Monitor["method"])} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--background)] px-3 text-[12px]"><option>GET</option><option>HEAD</option><option>POST</option><option>PUT</option></select></label>
      <label className="block text-[12px] font-medium">Type<select value={type} onChange={(event) => setType(event.target.value as Monitor["type"])} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--background)] px-3 text-[12px]"><option>HTTPS</option><option>HTTP</option><option>API</option></select></label>
      <label className="block text-[12px] font-medium">Interval<select value={interval} onChange={(event) => setInterval(Number(event.target.value))} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--background)] px-3 text-[12px]"><option value={60}>1 minute</option><option value={120}>2 minutes</option><option value={300}>5 minutes</option><option value={600}>10 minutes</option></select></label>
    </div>
    {error && <p role="alert" className="text-[12px] text-red-500">{error}</p>}
    <div className="flex justify-end gap-2 border-t border-[var(--line)] pt-4"><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary">{monitor ? "Save changes" : "Create monitor"}</Button></div>
  </form>;
}

export function MonitorsScreen() {
  const { monitors, ready, saveMonitor, deleteMonitor, notify } = useDemoStore();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [typeFilter, setTypeFilter] = useState("All types");
  const [sortKey, setSortKey] = useState<"name" | "responseTime" | "uptime">("name");
  const [ascending, setAscending] = useState(true);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Monitor | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Monitor | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);

  const filtered = useMemo(() => monitors.filter((monitor) => {
    const searchMatches = `${monitor.name} ${monitor.url} ${monitor.method}`.toLowerCase().includes(query.toLowerCase());
    return searchMatches && (statusFilter === "All statuses" || monitor.status === statusFilter) && (typeFilter === "All types" || monitor.type === typeFilter);
  }).sort((a, b) => {
    const result = sortKey === "name" ? a.name.localeCompare(b.name) : a[sortKey] - b[sortKey];
    return ascending ? result : -result;
  }), [monitors, query, statusFilter, typeFilter, sortKey, ascending]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  function save(monitor: Monitor) {
    saveMonitor(monitor);
    setFormOpen(false);
    setEditing(null);
    notify(editing ? "Monitor changes saved in this browser." : "Demo monitor added.");
  }
  function sortBy(key: typeof sortKey) {
    if (sortKey === key) setAscending(!ascending);
    else { setSortKey(key); setAscending(true); }
  }

  return <div>
    <PageHeader eyebrow="Workspace" title="Monitors" description={`${monitors.length} monitors · Demo data`}
      actions={<><Button onClick={() => { setEditing(null); setFormOpen(true); }} variant="primary"><Plus size={14} />Add monitor</Button></>} />
    <DemoNotice />
    <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
      {[["All monitors", monitors.length], ["Operational", monitors.filter((item) => item.status === "Operational").length], ["Needs attention", monitors.filter((item) => item.status === "Down" || item.status === "Degraded").length], ["Paused", monitors.filter((item) => item.status === "Paused").length]].map(([label, count]) => <div key={label} className="card p-4"><div className="text-[11px] text-[var(--muted)]">{label}</div><div className="mt-1 text-[21px] font-semibold">{count}</div></div>)}
    </div>
    <section className="card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-[var(--line)] p-3 md:flex-row md:items-center">
        <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--background)] px-3"><Search size={15} className="text-[var(--muted)]" /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search monitors..." className="w-full bg-transparent text-[12px] outline-none" /></label>
        <div className="flex gap-2"><Select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}><option>All statuses</option><option>Operational</option><option>Degraded</option><option>Down</option><option>Paused</option></Select><Select value={typeFilter} onChange={(event) => { setTypeFilter(event.target.value); setPage(1); }}><option>All types</option><option>HTTP</option><option>HTTPS</option><option>API</option></Select></div>
      </div>
      {!ready ? <div className="space-y-3 p-5">{Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-12" />)}</div> : filtered.length === 0 ? <EmptyState title="No monitors found" description={monitors.length ? "Try changing the search or filters." : "Add a monitor to start building your demo workspace."} action={<Button variant="primary" onClick={() => setFormOpen(true)}><Plus size={14} />Add monitor</Button>} /> : <>
        <TableContainer className="hidden md:block"><table className="w-full min-w-[790px] text-left"><thead><tr className="h-10 border-b border-[var(--line)] text-[10px] uppercase tracking-[.07em] text-[var(--muted)]"><th className="px-4">Monitor</th><th className="px-3">Status</th><th className="px-3"><button onClick={() => sortBy("uptime")} className="inline-flex items-center gap-1">Uptime {sortKey === "uptime" && (ascending ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}</button></th><th className="px-3"><button onClick={() => sortBy("responseTime")} className="inline-flex items-center gap-1">Response {sortKey === "responseTime" && (ascending ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}</button></th><th className="px-3">Interval</th><th className="px-3">Last checked</th><th className="px-3">Actions</th></tr></thead>
          <tbody>{visible.map((monitor) => <tr key={monitor.id} className="h-[62px] border-b border-[var(--line)] last:border-0 hover:bg-[var(--background)]"><td className="px-4"><Link href={`/dashboard/monitors/${monitor.id}`} className="block"><span className="text-[12px] font-semibold">{monitor.name}</span><span className="mt-0.5 block max-w-[270px] truncate text-[10px] text-[var(--muted)]">{monitor.method} · {monitor.url}</span></Link></td><td className="px-3"><StatusBadge value={monitor.status} /></td><td className="px-3 text-[12px]">{monitor.uptime.toFixed(2)}%</td><td className="px-3 text-[12px]">{monitor.responseTime || "—"}{monitor.responseTime ? " ms" : ""}</td><td className="px-3 text-[11px] text-[var(--muted)]">{monitor.interval >= 60 ? `${monitor.interval / 60} min` : `${monitor.interval}s`}</td><td className="px-3 text-[11px] text-[var(--muted)]">{monitor.lastChecked}</td><td className="relative px-3"><Button aria-label={`Actions for ${monitor.name}`} onClick={() => setMenuFor(menuFor === monitor.id ? null : monitor.id)}><MoreHorizontal size={15} /></Button>{menuFor === monitor.id && <div className="card absolute right-4 top-12 z-20 w-40 p-1 shadow-xl"><button onClick={() => { setEditing(monitor); setFormOpen(true); setMenuFor(null); }} className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-[11px] hover:bg-[var(--background)]"><Edit3 size={13} />Edit monitor</button><button onClick={() => { saveMonitor({ ...monitor, status: monitor.status === "Paused" ? "Operational" : "Paused" }); setMenuFor(null); notify(monitor.status === "Paused" ? "Monitor resumed." : "Monitor paused."); }} className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-[11px] hover:bg-[var(--background)]">{monitor.status === "Paused" ? <Play size={13} /> : <Pause size={13} />}{monitor.status === "Paused" ? "Resume" : "Pause"}</button><button onClick={() => { setDeleting(monitor); setMenuFor(null); }} className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-[11px] text-red-500 hover:bg-[var(--background)]"><Trash2 size={13} />Delete monitor</button></div>}</td></tr>)}</tbody>
        </table></TableContainer>
        <div className="divide-y divide-[var(--line)] md:hidden">{visible.map((monitor) => <div key={monitor.id} className="p-4"><div className="flex items-start justify-between gap-2"><Link href={`/dashboard/monitors/${monitor.id}`} className="min-w-0"><span className="block truncate text-[13px] font-semibold">{monitor.name}</span><span className="mt-1 block truncate text-[10px] text-[var(--muted)]">{monitor.url}</span></Link><StatusBadge value={monitor.status} /></div><div className="mt-3 grid grid-cols-3 gap-2 text-[10px]"><div><span className="text-[var(--muted)]">Uptime</span><p className="mt-1 text-[12px] font-medium">{monitor.uptime.toFixed(2)}%</p></div><div><span className="text-[var(--muted)]">Response</span><p className="mt-1 text-[12px] font-medium">{monitor.responseTime || "—"} ms</p></div><div><span className="text-[var(--muted)]">Interval</span><p className="mt-1 text-[12px] font-medium">{monitor.interval / 60} min</p></div></div><div className="mt-3 flex gap-2"><Button onClick={() => { setEditing(monitor); setFormOpen(true); }}><Edit3 size={13} />Edit</Button><Button onClick={() => { saveMonitor({ ...monitor, status: monitor.status === "Paused" ? "Operational" : "Paused" }); notify(monitor.status === "Paused" ? "Monitor resumed." : "Monitor paused."); }}>{monitor.status === "Paused" ? <Play size={13} /> : <Pause size={13} />}{monitor.status === "Paused" ? "Resume" : "Pause"}</Button><Button onClick={() => setDeleting(monitor)} variant="danger" aria-label="Delete monitor"><Trash2 size={13} /></Button></div></div>)}</div>
        <div className="flex items-center justify-between border-t border-[var(--line)] px-4 py-3"><span className="text-[11px] text-[var(--muted)]">Showing {filtered.length === 0 ? 0 : (page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of {filtered.length}</span><div className="flex gap-2"><Button disabled={page <= 1} aria-label="Previous page" onClick={() => setPage((value) => value - 1)}><ChevronLeft size={14} /></Button><span className="self-center text-[11px] text-[var(--muted)]">{page} / {totalPages}</span><Button disabled={page >= totalPages} aria-label="Next page" onClick={() => setPage((value) => value + 1)}><ChevronRight size={14} /></Button></div></div>
      </>}
    </section>
    <Dialog open={formOpen} onClose={() => setFormOpen(false)} title={editing ? "Edit monitor" : "Add monitor"} description="Configure a demo check. No network request will be sent." wide><MonitorForm monitor={editing ?? undefined} onSave={save} onClose={() => setFormOpen(false)} /></Dialog>
    <ConfirmDialog open={Boolean(deleting)} title="Delete monitor?" description={`Delete ${deleting?.name ?? "this monitor"} from this browser's demo data?`} onClose={() => setDeleting(null)} onConfirm={() => { if (deleting) deleteMonitor(deleting.id); notify("Demo monitor deleted."); setDeleting(null); }} />
  </div>;
}

export function MonitorDetailScreen({ id }: { id: string }) {
  const { monitors, incidents, saveMonitor, notify } = useDemoStore();
  const [editing, setEditing] = useState(false);
  const monitor = monitors.find((item) => item.id === id);
  if (!monitor) return <EmptyState title="Monitor not found" description="This monitor may have been removed from the demo workspace." action={<Link className="text-[12px] text-[var(--accent)]" href="/dashboard/monitors">Back to monitors</Link>} />;

  const history = Array.from({ length: 8 }, (_, index) => ({ time: `${index * 3} min ago`, code: monitor.status === "Down" && index < 2 ? 503 : 200, response: monitor.responseTime ? monitor.responseTime + ((index * 17) % 46) : 0 }));
  const relatedIncidents = incidents.filter((incident) => incident.monitorId === monitor.id);
  return <div>
    <div className="mb-5"><Link href="/dashboard/monitors" className="text-[11px] text-[var(--muted)]">← All monitors</Link></div>
    <PageHeader eyebrow={`${monitor.type} monitor · DEMO`} title={monitor.name} description={monitor.url} actions={<><Button onClick={() => { const updated = { ...monitor, status: monitor.status === "Paused" ? "Operational" as const : "Paused" as const }; saveMonitor(updated); notify(updated.status === "Paused" ? "Monitor paused." : "Monitor resumed."); }}>{monitor.status === "Paused" ? <Play size={14} /> : <Pause size={14} />}{monitor.status === "Paused" ? "Resume" : "Pause"}</Button><Button onClick={() => setEditing(true)}><Edit3 size={14} />Edit</Button><Button onClick={() => { saveMonitor({ ...monitor, lastChecked: "Just now", responseTime: 175 + Math.round(Math.random() * 140) }); notify("Simulated check completed."); }} variant="primary"><Activity size={14} />Check now</Button></>} />
    <DemoNotice />
    <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4"><div className="card p-4"><p className="text-[11px] text-[var(--muted)]">Current status</p><div className="mt-2"><StatusBadge value={monitor.status} /></div></div><div className="card p-4"><p className="text-[11px] text-[var(--muted)]">30-day uptime</p><p className="mt-1.5 text-[20px] font-semibold">{monitor.uptime.toFixed(2)}%</p></div><div className="card p-4"><p className="text-[11px] text-[var(--muted)]">Response time</p><p className="mt-1.5 text-[20px] font-semibold">{monitor.responseTime || "—"} <span className="text-[12px] font-normal text-[var(--muted)]">ms</span></p></div><div className="card p-4"><p className="text-[11px] text-[var(--muted)]">Check interval</p><p className="mt-1.5 text-[20px] font-semibold">{monitor.interval / 60} <span className="text-[12px] font-normal text-[var(--muted)]">min</span></p></div></div>
    <div className="grid gap-4 xl:grid-cols-2"><section className="card p-4"><h2 className="mb-2 text-[13px] font-semibold">Uptime history</h2><UptimeChart /></section><section className="card p-4"><h2 className="mb-2 text-[13px] font-semibold">Response time</h2><ResponseChart /></section></div>
    <div className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_.8fr]">
      <section className="card overflow-hidden"><div className="border-b border-[var(--line)] px-4 py-3"><h2 className="text-[13px] font-semibold">Recent checks</h2><p className="mt-1 text-[10px] text-[var(--muted)]">Sample check history · not live monitoring data</p></div><div className="overflow-x-auto"><table className="w-full min-w-[470px] text-left"><thead><tr className="h-9 text-[10px] uppercase tracking-wide text-[var(--muted)]"><th className="px-4">Checked</th><th className="px-3">Result</th><th className="px-3">HTTP code</th><th className="px-4">Response</th></tr></thead><tbody>{history.map((item, index) => <tr key={index} className="h-10 border-t border-[var(--line)] text-[11px]"><td className="px-4 text-[var(--muted)]">{index === 0 ? monitor.lastChecked : item.time}</td><td className="px-3"><span className={item.code === 200 ? "text-emerald-500" : "text-red-500"}>{item.code === 200 ? "Success" : "Failed"}</span></td><td className="px-3">{item.code}</td><td className="px-4">{item.response || "—"} ms</td></tr>)}</tbody></table></div></section>
      <div className="space-y-4"><section className="card p-4"><h2 className="text-[13px] font-semibold">Configuration</h2><dl className="mt-3 space-y-3 text-[11px]"><div className="flex justify-between"><dt className="text-[var(--muted)]">Method</dt><dd>{monitor.method}</dd></div><div className="flex justify-between gap-3"><dt className="text-[var(--muted)]">Monitor URL</dt><dd className="max-w-[200px] truncate text-right">{monitor.url}</dd></div><div className="flex justify-between"><dt className="text-[var(--muted)]">Created</dt><dd>{monitor.createdAt}</dd></div></dl></section><section className="card p-4"><h2 className="text-[13px] font-semibold">Incident history</h2>{relatedIncidents.length ? relatedIncidents.map((incident) => <Link key={incident.id} href={`/dashboard/incidents/${incident.id}`} className="mt-3 flex items-center justify-between gap-2 text-[11px] hover:text-[var(--accent)]"><span className="truncate">{incident.title}</span><StatusBadge value={incident.status} /></Link>) : <p className="mt-3 text-[11px] text-[var(--muted)]">No related incidents.</p>}</section></div>
    </div>
    <Dialog open={editing} onClose={() => setEditing(false)} title="Edit monitor" description="Changes are saved to this browser's demo data." wide><MonitorForm monitor={monitor} onSave={(value) => { saveMonitor(value); setEditing(false); notify("Monitor changes saved."); }} onClose={() => setEditing(false)} /></Dialog>
  </div>;
}

export function MonitorCreateScreen() {
  const { saveMonitor, notify } = useDemoStore();
  const router = useRouter();
  return <div><div className="mb-5"><Link href="/dashboard/monitors" className="text-[11px] text-[var(--muted)]">← All monitors</Link></div><PageHeader eyebrow="Workspace" title="Add monitor" description="Create a sample monitor. This does not send any network requests." /><DemoNotice /><section className="card max-w-2xl p-4 md:p-6"><MonitorForm onSave={(monitor) => { saveMonitor(monitor); notify("Demo monitor created."); router.push(`/dashboard/monitors/${monitor.id}`); }} onClose={() => router.push("/dashboard/monitors")} /></section></div>;
}
