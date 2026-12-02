"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronRight, Clock3, MessageSquare, RotateCcw, Search, Siren } from "lucide-react";
import { Button, EmptyState, PageHeader, Select, Skeleton, StatusBadge } from "@/components/demo-ui";

const incidentStatuses = ["Investigating", "Identified", "Monitoring", "Resolved"] as const;
const incidentSeverities = ["Minor", "Major", "Critical"] as const;
type IncidentStatus = (typeof incidentStatuses)[number];
type IncidentSeverity = (typeof incidentSeverities)[number];
type IncidentRow = {
  id: string;
  title: string;
  summary: string | null;
  status: IncidentStatus;
  severity: IncidentSeverity;
  startedAt: string;
  resolvedAt: string | null;
  updatedAt: string;
  durationSeconds: number;
  monitor: { id: string; name: string; status: string } | null;
  _count: { updates: number };
};
type IncidentDetail = IncidentRow & {
  monitor: { id: string; name: string; url: string; status: string; type: string } | null;
  updates: { id: string; status: IncidentStatus | null; message: string; createdAt: string; isPublic: boolean; author: { name: string } | null }[];
};
type IncidentListMeta = { total: number; totalPages: number; activeCount: number; investigatingCount: number; monitoringCount: number; resolvedCount: number };
const emptyMeta: IncidentListMeta = { total: 0, totalPages: 0, activeCount: 0, investigatingCount: 0, monitoringCount: 0, resolvedCount: 0 };

async function requestJson<T>(path: string, init?: RequestInit): Promise<{ data: T; meta?: IncidentListMeta }> {
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const result = await response.json() as { data?: T; meta?: IncidentListMeta; error?: { message?: string } };
  if (!response.ok || result.data === undefined) throw new Error(result.error?.message ?? "The request could not be completed.");
  return result as { data: T; meta?: IncidentListMeta };
}

function durationLabel(seconds: number) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [days ? `${days}d` : "", hours ? `${hours}h` : "", `${minutes}m`].filter(Boolean).join(" ");
}

function dateLabel(value: string) {
  return new Date(value).toLocaleString();
}

export function IncidentsScreen() {
  const [incidents, setIncidents] = useState<IncidentRow[]>([]);
  const [meta, setMeta] = useState<IncidentListMeta>(emptyMeta);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [severity, setSeverity] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyIncident, setBusyIncident] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      if (severity) params.set("severity", severity);
      const response = await requestJson<IncidentRow[]>(`/api/v1/incidents?${params}`);
      setIncidents(response.data);
      setMeta(response.meta ?? emptyMeta);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Incidents could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [page, search, severity, status]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) void refresh();
    });
    return () => controller.abort();
  }, [refresh]);
  useEffect(() => {
    const handleEvent = () => { void refresh(); };
    window.addEventListener("pulsewatch:realtime", handleEvent);
    return () => window.removeEventListener("pulsewatch:realtime", handleEvent);
  }, [refresh]);

  async function changeStatus(incident: IncidentRow, nextStatus: IncidentStatus) {
    setBusyIncident(incident.id);
    try {
      await requestJson(`/api/v1/incidents/${incident.id}/updates`, {
        method: "POST",
        body: JSON.stringify({ status: nextStatus, message: nextStatus === "Resolved" ? "Incident resolved by a team member." : "Incident reopened for further investigation." }),
      });
      await refresh();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Incident status could not be changed.");
    } finally {
      setBusyIncident("");
    }
  }

  const summary = useMemo(() => [
    { title: "Active", value: meta.activeCount, icon: Siren },
    { title: "Investigating", value: meta.investigatingCount, icon: Search },
    { title: "Monitoring", value: meta.monitoringCount, icon: Clock3 },
    { title: "Resolved", value: meta.resolvedCount, icon: CheckCircle2 },
  ], [meta]);

  return <div>
    <PageHeader eyebrow="Workspace" title="Incidents" description="Investigate service disruptions and keep a complete incident timeline." />
    {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-[12px] text-red-500">{error}</p>}
    <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">{summary.map(({ title, value, icon: Icon }) => <div key={title} className="card flex items-center justify-between p-4"><div><p className="text-[11px] text-[var(--muted)]">{title}</p><p className="mt-1 text-[21px] font-semibold">{value}</p></div><Icon size={18} className="text-[var(--muted)]" /></div>)}</div>
    <section className="card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-[var(--line)] p-3 md:flex-row">
        <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--background)] px-3"><Search size={15} className="text-[var(--muted)]" /><input value={search} onChange={(event) => { setPage(1); setSearch(event.target.value); }} placeholder="Search title, monitor, or details..." className="w-full bg-transparent text-[12px] outline-none" /></label>
        <div className="flex gap-2"><Select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }}><option value="">All statuses</option>{incidentStatuses.map((item) => <option key={item}>{item}</option>)}</Select><Select value={severity} onChange={(event) => { setPage(1); setSeverity(event.target.value); }}><option value="">All severities</option>{incidentSeverities.map((item) => <option key={item}>{item}</option>)}</Select></div>
      </div>
      {loading ? <div className="space-y-3 p-5">{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-14" />)}</div> : incidents.length === 0 ? <EmptyState title="No incidents match" description="Incidents created by monitor outages and team updates will appear here." /> : <>
        <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[740px] text-left"><thead><tr className="h-10 border-b border-[var(--line)] text-[10px] uppercase tracking-wide text-[var(--muted)]"><th className="px-4">Incident</th><th>Status</th><th>Severity</th><th>Monitor</th><th>Duration</th><th>Updated</th><th /></tr></thead><tbody>{incidents.map((incident) => <tr key={incident.id} className="h-[58px] border-b border-[var(--line)] last:border-0 hover:bg-[var(--background)]"><td className="px-4"><Link href={`/dashboard/incidents/${incident.id}`} className="block"><span className="text-[12px] font-semibold">{incident.title}</span><span className="mt-0.5 block text-[10px] text-[var(--muted)]">{incident.id.toUpperCase()}</span></Link></td><td><StatusBadge value={incident.status} /></td><td><StatusBadge value={incident.severity} /></td><td className="text-[11px]">{incident.monitor?.name ?? "Monitor removed"}</td><td className="text-[11px]">{durationLabel(incident.durationSeconds)}</td><td className="text-[11px] text-[var(--muted)]">{dateLabel(incident.updatedAt)}</td><td className="px-2"><Button disabled={busyIncident === incident.id} onClick={() => void changeStatus(incident, incident.status === "Resolved" ? "Investigating" : "Resolved")}>{incident.status === "Resolved" ? <RotateCcw size={13} /> : <CheckCircle2 size={13} />}{incident.status === "Resolved" ? "Reopen" : "Resolve"}</Button></td></tr>)}</tbody></table></div>
        <div className="divide-y divide-[var(--line)] md:hidden">{incidents.map((incident) => <article key={incident.id} className="p-4"><div className="flex justify-between gap-2"><Link href={`/dashboard/incidents/${incident.id}`} className="min-w-0 truncate text-[13px] font-semibold">{incident.title}</Link><StatusBadge value={incident.status} /></div><div className="mt-2 flex flex-wrap gap-2 text-[10px] text-[var(--muted)]"><span>{incident.severity}</span><span>·</span><span>{incident.monitor?.name ?? "Monitor removed"}</span><span>·</span><span>{durationLabel(incident.durationSeconds)}</span></div><Button disabled={busyIncident === incident.id} className="mt-3" onClick={() => void changeStatus(incident, incident.status === "Resolved" ? "Investigating" : "Resolved")}>{incident.status === "Resolved" ? "Reopen" : "Resolve"}</Button></article>)}</div>
        <div className="flex items-center justify-between border-t border-[var(--line)] px-4 py-3 text-[11px] text-[var(--muted)]"><span>{meta.total} incidents</span><div className="flex gap-2"><Button disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</Button><span className="px-2 py-2">{page} / {Math.max(1, meta.totalPages)}</span><Button disabled={page >= meta.totalPages} onClick={() => setPage((value) => value + 1)}>Next</Button></div></div>
      </>}
    </section>
  </div>;
}

export function IncidentDetailScreen({ id }: { id: string }) {
  const [incident, setIncident] = useState<IncidentDetail | null>(null);
  const [message, setMessage] = useState("");
  const [nextStatus, setNextStatus] = useState<IncidentStatus>("Investigating");
  const [nextSeverity, setNextSeverity] = useState<IncidentSeverity>("Major");
  const [publishPublicly, setPublishPublicly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const result = await requestJson<IncidentDetail>(`/api/v1/incidents/${id}`);
      setIncident(result.data);
      setNextStatus(result.data.status);
      setNextSeverity(result.data.severity);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Incident could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) void refresh();
    });
    return () => controller.abort();
  }, [refresh]);
  useEffect(() => {
    const handleEvent = () => { void refresh(); };
    window.addEventListener("pulsewatch:realtime", handleEvent);
    return () => window.removeEventListener("pulsewatch:realtime", handleEvent);
  }, [refresh]);

  async function postUpdate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!message.trim()) return;
    setSaving(true);
    setError("");
    try {
      await requestJson(`/api/v1/incidents/${id}/updates`, {
        method: "POST",
        body: JSON.stringify({ message: message.trim(), status: nextStatus, severity: nextSeverity, publishPublicly }),
      });
      setMessage("");
      setPublishPublicly(false);
      await refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Incident update could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(status: IncidentStatus) {
    setSaving(true);
    setError("");
    try {
      await requestJson(`/api/v1/incidents/${id}/updates`, {
        method: "POST",
        body: JSON.stringify({ message: status === "Resolved" ? "Incident resolved by a team member." : "Incident reopened for further investigation.", status }),
      });
      await refresh();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Incident status could not be changed.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>;
  if (!incident) return <EmptyState title="Incident not found" description={error || "It may have been removed or is not accessible to this team."} action={<Link href="/dashboard/incidents" className="text-[12px] text-[var(--accent)]">Back to incidents</Link>} />;

  const timeline = [...incident.updates].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const actionStatus = incident.status === "Resolved" ? "Investigating" : "Resolved";
  return <div>
    <div className="mb-5"><Link href="/dashboard/incidents" className="text-[11px] text-[var(--muted)]">← All incidents</Link></div>
    <PageHeader eyebrow={`${incident.id.toUpperCase()} · INCIDENT`} title={incident.title} description={`Started ${dateLabel(incident.startedAt)} · ${durationLabel(incident.durationSeconds)}`}
      actions={<Button variant="primary" disabled={saving} onClick={() => void changeStatus(actionStatus)}>{incident.status === "Resolved" ? <RotateCcw size={14} /> : <CheckCircle2 size={14} />}{incident.status === "Resolved" ? "Reopen incident" : "Resolve incident"}</Button>} />
    {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-[12px] text-red-500">{error}</p>}
    <div className="mb-4 grid gap-3 sm:grid-cols-3"><div className="card p-4"><p className="text-[11px] text-[var(--muted)]">Status</p><div className="mt-2"><StatusBadge value={incident.status} /></div></div><div className="card p-4"><p className="text-[11px] text-[var(--muted)]">Severity</p><div className="mt-2"><StatusBadge value={incident.severity} /></div></div><div className="card p-4"><p className="text-[11px] text-[var(--muted)]">Affected monitor</p>{incident.monitor ? <Link href={`/dashboard/monitors/${incident.monitor.id}`} className="mt-2 block text-[12px] font-semibold text-[var(--accent)]">{incident.monitor.name} <ChevronRight className="inline" size={13} /></Link> : <p className="mt-2 text-[12px]">Monitor removed</p>}</div></div>
    <div className="grid gap-4 xl:grid-cols-[1.3fr_.7fr]">
      <section className="card p-4 md:p-5"><div className="mb-5 flex items-center gap-2"><Clock3 size={16} className="text-[var(--accent)]" /><h2 className="text-[14px] font-semibold">Incident timeline</h2></div>
        {timeline.length ? <ol className="space-y-0">{timeline.map((entry, index) => <li key={entry.id} className="relative flex gap-3 pb-6 last:pb-0"><span className="relative z-10 mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[var(--line)] bg-[var(--card)]"><span className="h-2 w-2 rounded-full bg-[var(--accent)]" /></span>{index < timeline.length - 1 && <span className="absolute bottom-0 left-[13px] top-7 w-px bg-[var(--line)]" />}<div className="min-w-0"><div className="flex flex-wrap items-center gap-2">{entry.status && <StatusBadge value={entry.status} />}<time className="text-[10px] text-[var(--muted)]">{dateLabel(entry.createdAt)}</time><span className="text-[9px] text-[var(--muted)]">{entry.isPublic ? "Public update" : "Internal update"}</span></div><p className="mt-2 text-[12px] leading-5">{entry.message}</p><p className="mt-1 text-[10px] text-[var(--muted)]">{entry.author?.name ?? "PulseWatch monitoring"}</p></div></li>)}</ol> : <p className="text-[12px] text-[var(--muted)]">No timeline updates yet.</p>}
        <form onSubmit={postUpdate} className="mt-6 border-t border-[var(--line)] pt-4"><label htmlFor="incident-update" className="mb-2 flex items-center gap-2 text-[12px] font-semibold"><MessageSquare size={14} />Add an update</label><textarea id="incident-update" value={message} onChange={(event) => setMessage(event.target.value)} rows={3} maxLength={2000} required placeholder="Share an investigation update..." className="w-full resize-y rounded-lg border border-[var(--line)] bg-[var(--background)] p-3 text-[12px] outline-none focus:border-[var(--accent)]" /><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-[10px] font-medium">Set status<Select value={nextStatus} onChange={(event) => setNextStatus(event.target.value as IncidentStatus)} className="mt-1.5">{incidentStatuses.map((state) => <option key={state}>{state}</option>)}</Select></label><label className="text-[10px] font-medium">Set severity<Select value={nextSeverity} onChange={(event) => setNextSeverity(event.target.value as IncidentSeverity)} className="mt-1.5">{incidentSeverities.map((severity) => <option key={severity}>{severity}</option>)}</Select></label></div><label className="mt-3 flex items-start gap-2 text-[10px] text-[var(--muted)]"><input type="checkbox" checked={publishPublicly} onChange={(event) => setPublishPublicly(event.target.checked)} /><span>Publish this update on public status pages that include the affected monitor. Review the text for sensitive information.</span></label><div className="mt-3 flex justify-end"><Button type="submit" variant="primary" disabled={saving || !message.trim()}>{saving ? "Saving..." : "Post update"}</Button></div></form>
      </section>
      <section className="card h-fit p-4"><h2 className="text-[13px] font-semibold">Incident details</h2><dl className="mt-4 space-y-3 text-[11px]"><div className="flex justify-between gap-3"><dt className="text-[var(--muted)]">Started</dt><dd className="text-right">{dateLabel(incident.startedAt)}</dd></div><div className="flex justify-between"><dt className="text-[var(--muted)]">Duration</dt><dd>{durationLabel(incident.durationSeconds)}</dd></div>{incident.resolvedAt && <div className="flex justify-between gap-3"><dt className="text-[var(--muted)]">Resolved</dt><dd className="text-right">{dateLabel(incident.resolvedAt)}</dd></div>}<div className="flex justify-between"><dt className="text-[var(--muted)]">Timeline updates</dt><dd>{incident.updates.length}</dd></div><div className="flex justify-between"><dt className="text-[var(--muted)]">Current status</dt><dd><StatusBadge value={incident.status} /></dd></div></dl>{incident.summary && <div className="mt-5 border-t border-[var(--line)] pt-4"><p className="text-[10px] font-semibold uppercase text-[var(--muted)]">Latest failure details</p><p className="mt-2 break-words text-[11px] leading-5">{incident.summary}</p></div>}{incident.monitor && <div className="mt-5 border-t border-[var(--line)] pt-4"><p className="text-[10px] font-semibold uppercase text-[var(--muted)]">Monitor</p><p className="mt-2 text-[11px] font-medium">{incident.monitor.name} · {incident.monitor.status}</p><p className="mt-1 break-all text-[10px] text-[var(--muted)]">{incident.monitor.url}</p></div>}</section>
    </div>
  </div>;
}
