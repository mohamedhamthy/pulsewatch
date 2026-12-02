"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Edit3, Pause, Play, Plus, Search, Trash2 } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button, Dialog, EmptyState, PageHeader, Select, Skeleton, StatusBadge, TextInput } from "@/components/demo-ui";
import { useDemoStore } from "@/lib/demo-store";

type MonitorRecord = {
  id: string;
  name: string;
  url: string;
  method: string;
  type: "HTTP" | "HTTPS" | "API";
  status: "Unknown" | "Operational" | "Degraded" | "Down" | "Paused";
  intervalSeconds: number;
  timeoutMs: number;
  failureThreshold: number;
  expectedStatusCodes: number[];
  lastCheckedAt: string | null;
  lastResponseTimeMs: number | null;
  uptimePercent: number | null;
  checksSampled: number;
  createdAt: string;
  updatedAt: string;
};

type MonitorCheckRecord = {
  id: string;
  checkedAt: string;
  success: boolean;
  statusCode: number | null;
  responseTimeMs: number | null;
  errorCode: string | null;
  errorDetails: string | null;
};

type MonitorDetail = MonitorRecord & {
  checks: MonitorCheckRecord[];
  incidents: { id: string; title: string; status: string; severity: string; startedAt: string; resolvedAt: string | null }[];
};

type MonitorInput = {
  name: string;
  url: string;
  method: string;
  type: "HTTP" | "HTTPS" | "API";
  intervalSeconds: number;
  timeoutMs: number;
  failureThreshold: number;
  expectedStatusCodes: number[];
  headers?: Record<string, string>;
};

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const result = await response.json() as { data?: T; error?: { message?: string } };
  if (!response.ok) throw new Error(result.error?.message ?? "The request could not be completed.");
  if (result.data === undefined) throw new Error("The server returned an invalid response.");
  return result.data;
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString() : "No checks yet";
}

function MonitorForm({ monitor, onSave, onClose }: {
  monitor?: MonitorRecord;
  onSave: (value: MonitorInput) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(monitor?.name ?? "");
  const [url, setUrl] = useState(monitor?.url ?? "");
  const [method, setMethod] = useState(monitor?.method ?? "GET");
  const [type, setType] = useState<MonitorInput["type"]>(monitor?.type ?? "HTTPS");
  const [intervalSeconds, setIntervalSeconds] = useState(monitor?.intervalSeconds ?? 60);
  const [timeoutMs, setTimeoutMs] = useState(monitor?.timeoutMs ?? 10000);
  const [failureThreshold, setFailureThreshold] = useState(monitor?.failureThreshold ?? 2);
  const [expectedCodes, setExpectedCodes] = useState(monitor?.expectedStatusCodes.join(", ") ?? "200");
  const [headersJson, setHeadersJson] = useState("");
  const [clearHeaders, setClearHeaders] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const expectedStatusCodes = expectedCodes.split(",").map((value) => Number(value.trim()));
    if (!expectedStatusCodes.length || expectedStatusCodes.some((value) => !Number.isInteger(value) || value < 100 || value > 599)) {
      setError("Enter one or more valid HTTP status codes, separated by commas.");
      return;
    }
    let headers: Record<string, string> | undefined;
    if (clearHeaders) {
      headers = {};
    } else if (headersJson.trim()) {
      try {
        const parsed: unknown = JSON.parse(headersJson);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || Object.values(parsed).some((value) => typeof value !== "string")) {
          throw new Error("Headers must be a JSON object with string values.");
        }
        headers = parsed as Record<string, string>;
      } catch {
        setError("Custom headers must be valid JSON with string values.");
        return;
      }
    }
    setPending(true);
    try {
      await onSave({
        name, url, method, type, intervalSeconds, timeoutMs, failureThreshold, expectedStatusCodes,
        ...(headers !== undefined ? { headers } : {}),
      });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The monitor could not be saved.");
    } finally {
      setPending(false);
    }
  }

  return <form onSubmit={submit} className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-[12px] font-medium">Name<TextInput required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="Production API" className="mt-1.5" /></label>
      <label className="text-[12px] font-medium">URL<TextInput required type="url" maxLength={2048} value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com/health" className="mt-1.5" /></label>
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="text-[12px] font-medium">Method<Select value={method} onChange={(event) => setMethod(event.target.value)} className="mt-1.5 w-full"><option>GET</option><option>HEAD</option><option>POST</option><option>PUT</option><option>PATCH</option><option>DELETE</option><option>OPTIONS</option></Select></label>
      <label className="text-[12px] font-medium">Type<Select value={type} onChange={(event) => setType(event.target.value as MonitorInput["type"])} className="mt-1.5 w-full"><option>HTTPS</option><option>HTTP</option><option>API</option></Select></label>
      <label className="text-[12px] font-medium">Interval (seconds)<TextInput type="number" min={60} max={3600} required value={intervalSeconds} onChange={(event) => setIntervalSeconds(Number(event.target.value))} className="mt-1.5" /></label>
      <label className="text-[12px] font-medium">Timeout (milliseconds)<TextInput type="number" min={1000} max={60000} step={500} required value={timeoutMs} onChange={(event) => setTimeoutMs(Number(event.target.value))} className="mt-1.5" /></label>
      <label className="text-[12px] font-medium">Consecutive failures before DOWN<TextInput type="number" min={1} max={5} required value={failureThreshold} onChange={(event) => setFailureThreshold(Number(event.target.value))} className="mt-1.5" /></label>
      <label className="text-[12px] font-medium sm:col-span-2">Expected HTTP status codes<TextInput required value={expectedCodes} onChange={(event) => setExpectedCodes(event.target.value)} placeholder="200, 204" className="mt-1.5" /></label>
    </div>
    <label className="block text-[12px] font-medium">Replace custom headers (JSON, optional)<textarea value={headersJson} onChange={(event) => setHeadersJson(event.target.value)} rows={3} autoComplete="off" spellCheck={false} placeholder={'{"Authorization":"Bearer …","Accept":"application/json"}'} className="field mt-1.5 py-2 font-mono text-[11px]" /><span className="mt-1 block text-[10px] font-normal text-[var(--muted)]">Headers are encrypted at rest and never returned by the API. Leave blank to keep saved headers.</span></label>
    {monitor && <label className="flex items-center gap-2 text-[11px] text-[var(--muted)]"><input type="checkbox" checked={clearHeaders} onChange={(event) => setClearHeaders(event.target.checked)} />Remove saved custom headers</label>}
    {error && <p role="alert" className="text-[12px] text-red-500">{error}</p>}
    <div className="flex justify-end gap-2 border-t border-[var(--line)] pt-4"><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : monitor ? "Save monitor" : "Create monitor"}</Button></div>
  </form>;
}

export function DatabaseMonitorsScreen() {
  const { notify } = useDemoStore();
  const [monitors, setMonitors] = useState<MonitorRecord[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MonitorRecord | null>(null);
  const [deleting, setDeleting] = useState<MonitorRecord | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(page), pageSize: "10", sortBy, sortOrder });
    if (query.trim()) params.set("search", query.trim());
    if (status) params.set("status", status);
    if (type) params.set("type", type);
    try {
      const response = await fetch(`/api/v1/monitors?${params}`, { cache: "no-store", signal });
      const result = await response.json() as {
        data?: MonitorRecord[];
        meta?: { total?: number; totalPages?: number };
        error?: { message?: string };
      };
      if (!response.ok) throw new Error(result.error?.message ?? "Could not load monitors.");
      setMonitors(result.data ?? []);
      setTotal(result.meta?.total ?? 0);
      setTotalPages(result.meta?.totalPages ?? 1);
    } catch (loadError) {
      if (loadError instanceof DOMException && loadError.name === "AbortError") return;
      setError(loadError instanceof Error ? loadError.message : "Could not load monitors.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [page, query, sortBy, sortOrder, status, type]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) void load(controller.signal);
    });
    return () => controller.abort();
  }, [load]);

  async function saveMonitor(value: MonitorInput) {
    await apiRequest(editing ? `/api/v1/monitors/${editing.id}` : "/api/v1/monitors", {
      method: editing ? "PATCH" : "POST",
      body: JSON.stringify(value),
    });
    setFormOpen(false);
    setEditing(null);
    notify(editing ? "Monitor updated." : "Monitor created.");
    await load();
  }

  async function toggleMonitor(monitor: MonitorRecord) {
    setPendingId(monitor.id);
    try {
      const action = monitor.status === "Paused" ? "resume" : "pause";
      await apiRequest(`/api/v1/monitors/${monitor.id}/${action}`, { method: "POST" });
      notify(monitor.status === "Paused" ? "Monitor resumed. Run a check to confirm its status." : "Monitor paused.");
      await load();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "The monitor state could not be updated.");
    } finally {
      setPendingId(null);
    }
  }

  async function runCheck(monitor: MonitorRecord) {
    setPendingId(monitor.id);
    try {
      const check = await apiRequest<MonitorCheckRecord>(`/api/v1/monitors/${monitor.id}/checks`, { method: "POST" });
      notify(check.success ? `Check passed with HTTP ${check.statusCode}.` : `Check failed: ${check.errorDetails ?? check.errorCode ?? "request error"}`);
      await load();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "The manual check failed.");
    } finally {
      setPendingId(null);
    }
  }

  async function deleteMonitor() {
    if (!deleting) return;
    setPendingId(deleting.id);
    try {
      await apiRequest(`/api/v1/monitors/${deleting.id}`, { method: "DELETE" });
      setDeleting(null);
      notify("Monitor deleted.");
      if (monitors.length === 1 && page > 1) setPage((current) => current - 1);
      else await load();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "The monitor could not be deleted.");
    } finally {
      setPendingId(null);
    }
  }

  function changeSort(next: string) {
    if (sortBy === next) setSortOrder((current) => current === "asc" ? "desc" : "asc");
    else { setSortBy(next); setSortOrder("asc"); }
    setPage(1);
  }
  const rangeLabel = useMemo(() => total === 0 ? "0 monitors" : `${(page - 1) * 10 + 1}–${Math.min(page * 10, total)} of ${total}`, [page, total]);

  return <div>
    <PageHeader eyebrow="Workspace" title="Monitors" description={`${total} database-backed monitors`}
      actions={<Button variant="primary" onClick={() => { setEditing(null); setFormOpen(true); }}><Plus size={14} />Add monitor</Button>} />
    {error && <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/5 px-4 py-3 text-[12px] text-red-500"><span>{error}</span><button onClick={() => void load()} className="font-semibold underline">Retry</button></div>}
    <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
      {[["All monitors", total], ["Operational", monitors.filter((item) => item.status === "Operational").length], ["Needs attention", monitors.filter((item) => item.status === "Down" || item.status === "Degraded").length], ["Paused", monitors.filter((item) => item.status === "Paused").length]].map(([label, count]) => <div key={label} className="card p-4"><div className="text-[11px] text-[var(--muted)]">{label}</div><div className="mt-1 text-[21px] font-semibold">{loading ? "—" : count}</div></div>)}
    </div>
    <section className="card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-[var(--line)] p-3 md:flex-row md:items-center">
        <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--background)] px-3"><Search size={15} className="text-[var(--muted)]" /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search monitors..." className="w-full bg-transparent text-[12px] outline-none" /></label>
        <div className="flex flex-wrap gap-2"><Select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option><option>Unknown</option><option>Operational</option><option>Degraded</option><option>Down</option><option>Paused</option></Select><Select value={type} onChange={(event) => { setType(event.target.value); setPage(1); }}><option value="">All types</option><option>HTTP</option><option>HTTPS</option><option>API</option></Select><Select value={sortBy} onChange={(event) => changeSort(event.target.value)}><option value="createdAt">Created date</option><option value="name">Name</option><option value="status">Status</option><option value="lastCheckedAt">Last checked</option></Select><Button aria-label={`Sort ${sortOrder === "asc" ? "ascending" : "descending"}`} onClick={() => setSortOrder((current) => current === "asc" ? "desc" : "asc")}>{sortOrder === "asc" ? <ArrowUp size={14} /> : <ArrowDown size={14} />}</Button></div>
      </div>
      {loading ? <div className="space-y-3 p-5">{Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-12" />)}</div> : monitors.length === 0 ? <EmptyState title={query || status || type ? "No monitors found" : "No monitors yet"} description={query || status || type ? "Try changing the search or filters." : "Create a monitor to start recording real HTTP checks."} action={<Button variant="primary" onClick={() => setFormOpen(true)}><Plus size={14} />Add monitor</Button>} /> : <>
        <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[790px] text-left"><thead><tr className="h-10 border-b border-[var(--line)] text-[10px] uppercase tracking-[.07em] text-[var(--muted)]"><th className="px-4">Monitor</th><th className="px-3">Status</th><th className="px-3">Check success</th><th className="px-3">Response</th><th className="px-3">Interval</th><th className="px-3">Last checked</th><th className="px-3">Actions</th></tr></thead><tbody>
          {monitors.map((monitor) => <tr key={monitor.id} className="h-[62px] border-b border-[var(--line)] last:border-0 hover:bg-[var(--background)]"><td className="px-4"><Link href={`/dashboard/monitors/${monitor.id}`} className="block"><span className="text-[12px] font-semibold">{monitor.name}</span><span className="mt-0.5 block max-w-[270px] truncate text-[10px] text-[var(--muted)]">{monitor.method} · {monitor.url}</span></Link></td><td className="px-3"><StatusBadge value={monitor.status} /></td><td className="px-3 text-[12px]">{monitor.uptimePercent === null ? "No checks" : `${monitor.uptimePercent.toFixed(2)}%`}<span className="block text-[9px] text-[var(--muted)]">{monitor.checksSampled} stored</span></td><td className="px-3 text-[12px]">{monitor.lastResponseTimeMs === null ? "—" : `${monitor.lastResponseTimeMs} ms`}</td><td className="px-3 text-[11px] text-[var(--muted)]">{monitor.intervalSeconds}s</td><td className="px-3 text-[11px] text-[var(--muted)]">{formatDate(monitor.lastCheckedAt)}</td><td className="px-3"><div className="flex items-center gap-1"><Button size="sm" onClick={() => void runCheck(monitor)} disabled={pendingId === monitor.id} aria-label={`Run a check for ${monitor.name}`}><Activity size={13} /></Button><Button size="sm" onClick={() => { setEditing(monitor); setFormOpen(true); }} aria-label={`Edit ${monitor.name}`}><Edit3 size={13} /></Button><Button size="sm" onClick={() => void toggleMonitor(monitor)} disabled={pendingId === monitor.id} aria-label={monitor.status === "Paused" ? `Resume ${monitor.name}` : `Pause ${monitor.name}`}>{monitor.status === "Paused" ? <Play size={13} /> : <Pause size={13} />}</Button><Button size="sm" variant="danger" onClick={() => setDeleting(monitor)} aria-label={`Delete ${monitor.name}`}><Trash2 size={13} /></Button></div></td></tr>)}
        </tbody></table></div>
        <div className="divide-y divide-[var(--line)] md:hidden">{monitors.map((monitor) => <article key={monitor.id} className="p-4"><div className="flex items-start justify-between gap-2"><Link href={`/dashboard/monitors/${monitor.id}`} className="min-w-0"><span className="block truncate text-[13px] font-semibold">{monitor.name}</span><span className="mt-1 block truncate text-[10px] text-[var(--muted)]">{monitor.url}</span></Link><StatusBadge value={monitor.status} /></div><div className="mt-3 grid grid-cols-3 gap-2 text-[10px]"><div><span className="text-[var(--muted)]">Check success</span><p className="mt-1 text-[12px] font-medium">{monitor.uptimePercent === null ? "—" : `${monitor.uptimePercent.toFixed(2)}%`}</p></div><div><span className="text-[var(--muted)]">Response</span><p className="mt-1 text-[12px] font-medium">{monitor.lastResponseTimeMs === null ? "—" : `${monitor.lastResponseTimeMs} ms`}</p></div><div><span className="text-[var(--muted)]">Interval</span><p className="mt-1 text-[12px] font-medium">{monitor.intervalSeconds}s</p></div></div><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" onClick={() => void runCheck(monitor)} disabled={pendingId === monitor.id}><Activity size={13} />Check</Button><Button size="sm" onClick={() => { setEditing(monitor); setFormOpen(true); }}><Edit3 size={13} />Edit</Button><Button size="sm" onClick={() => void toggleMonitor(monitor)} disabled={pendingId === monitor.id}>{monitor.status === "Paused" ? <Play size={13} /> : <Pause size={13} />}{monitor.status === "Paused" ? "Resume" : "Pause"}</Button><Button size="sm" variant="danger" onClick={() => setDeleting(monitor)}><Trash2 size={13} />Delete</Button></div></article>)}</div>
        <div className="flex items-center justify-between border-t border-[var(--line)] px-4 py-3"><span className="text-[11px] text-[var(--muted)]">Showing {rangeLabel}</span><div className="flex gap-2"><Button disabled={page <= 1} aria-label="Previous page" onClick={() => setPage((value) => value - 1)}><ChevronLeft size={14} /></Button><span className="self-center text-[11px] text-[var(--muted)]">{page} / {totalPages}</span><Button disabled={page >= totalPages} aria-label="Next page" onClick={() => setPage((value) => value + 1)}><ChevronRight size={14} /></Button></div></div>
      </>}
    </section>
    <Dialog open={formOpen} onClose={() => { setFormOpen(false); setEditing(null); }} title={editing ? "Edit monitor" : "Add monitor"} description="Changes are stored in the workspace database. Monitor destinations are checked for public DNS addresses." wide><MonitorForm monitor={editing ?? undefined} onSave={saveMonitor} onClose={() => { setFormOpen(false); setEditing(null); }} /></Dialog>
    <Dialog open={Boolean(deleting)} onClose={() => setDeleting(null)} title="Delete monitor?" description={`This permanently removes ${deleting?.name ?? "this monitor"} and its associated check history.`}><div className="flex justify-end gap-2"><Button onClick={() => setDeleting(null)}>Cancel</Button><Button variant="danger" disabled={pendingId === deleting?.id} onClick={() => void deleteMonitor()}>{pendingId === deleting?.id ? "Deleting..." : "Delete monitor"}</Button></div></Dialog>
  </div>;
}

function CheckChart({ checks, dataKey, color, label }: { checks: MonitorCheckRecord[]; dataKey: "successPercent" | "responseTimeMs"; color: string; label: string }) {
  const data = [...checks].reverse().map((check) => ({
    time: new Date(check.checkedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    successPercent: check.success ? 100 : 0,
    responseTimeMs: check.responseTimeMs,
  })).filter((check) => dataKey !== "responseTimeMs" || check.responseTimeMs !== null);
  if (!data.length) return <EmptyState title="No check data yet" description="Run a manual check to begin building this history." />;
  return <div className="h-[220px] w-full"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}><CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="time" tick={{ fill: "var(--muted)", fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis domain={dataKey === "successPercent" ? [0, 100] : ["auto", "auto"]} tick={{ fill: "var(--muted)", fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={{ backgroundColor: "var(--card)", border: "1px solid var(--line)", borderRadius: 8, color: "var(--foreground)", fontSize: 11 }} formatter={(value) => [dataKey === "successPercent" ? `${value}%` : `${value} ms`, label]} /><Line type="monotone" dataKey={dataKey} name={label} stroke={color} strokeWidth={2} dot={{ r: 3 }} connectNulls /></LineChart></ResponsiveContainer></div>;
}

export function DatabaseMonitorDetailScreen({ id }: { id: string }) {
  const { notify } = useDemoStore();
  const [monitor, setMonitor] = useState<MonitorDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setMonitor(await apiRequest<MonitorDetail>(`/api/v1/monitors/${id}`));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load monitor.");
    } finally {
      setLoading(false);
    }
  }, [id]);
  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) void load();
    });
    return () => controller.abort();
  }, [load]);

  async function save(value: MonitorInput) {
    await apiRequest(`/api/v1/monitors/${id}`, { method: "PATCH", body: JSON.stringify(value) });
    setEditing(false);
    notify("Monitor updated.");
    await load();
  }
  async function checkNow() {
    setPending(true);
    try {
      const check = await apiRequest<MonitorCheckRecord>(`/api/v1/monitors/${id}/checks`, { method: "POST" });
      notify(check.success ? `Check passed with HTTP ${check.statusCode}.` : `Check failed: ${check.errorDetails ?? check.errorCode ?? "request error"}`);
      await load();
    } catch (checkError) {
      setError(checkError instanceof Error ? checkError.message : "The check failed.");
    } finally {
      setPending(false);
    }
  }
  async function togglePause() {
    if (!monitor) return;
    setPending(true);
    try {
      const action = monitor.status === "Paused" ? "resume" : "pause";
      await apiRequest(`/api/v1/monitors/${id}/${action}`, { method: "POST" });
      notify(monitor.status === "Paused" ? "Monitor resumed. Run a check to verify status." : "Monitor paused.");
      await load();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "The monitor could not be updated.");
    } finally {
      setPending(false);
    }
  }

  if (loading) return <div className="space-y-4"><Skeleton className="h-20" /><Skeleton className="h-44" /><Skeleton className="h-64" /></div>;
  if (error && !monitor) return <div role="alert"><EmptyState title="Unable to load monitor" description={error} action={<Button onClick={() => void load()}>Retry</Button>} /></div>;
  if (!monitor) return <EmptyState title="Monitor not found" description="It may have been deleted or is not part of your workspace." action={<Link className="text-[12px] text-[var(--accent)]" href="/dashboard/monitors">Back to monitors</Link>} />;

  return <div>
    <div className="mb-5"><Link href="/dashboard/monitors" className="text-[11px] text-[var(--muted)]">← All monitors</Link></div>
    {error && <p role="alert" className="mb-3 text-[12px] text-red-500">{error}</p>}
    <PageHeader eyebrow={`${monitor.type} monitor · Database`} title={monitor.name} description={monitor.url} actions={<><Button onClick={() => void togglePause()} disabled={pending}>{monitor.status === "Paused" ? <Play size={14} /> : <Pause size={14} />}{monitor.status === "Paused" ? "Resume" : "Pause"}</Button><Button onClick={() => setEditing(true)}><Edit3 size={14} />Edit</Button><Button onClick={() => void checkNow()} variant="primary" disabled={pending}><Activity size={14} />{pending ? "Checking..." : "Check now"}</Button></>} />
    <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4"><div className="card p-4"><p className="text-[11px] text-[var(--muted)]">Current status</p><div className="mt-2"><StatusBadge value={monitor.status} /></div></div><div className="card p-4"><p className="text-[11px] text-[var(--muted)]">Observed check success</p><p className="mt-1.5 text-[20px] font-semibold">{monitor.uptimePercent === null ? "—" : `${monitor.uptimePercent.toFixed(2)}%`}</p><p className="mt-1 text-[10px] text-[var(--muted)]">{monitor.checksSampled} checks stored</p></div><div className="card p-4"><p className="text-[11px] text-[var(--muted)]">Last response</p><p className="mt-1.5 text-[20px] font-semibold">{monitor.lastResponseTimeMs === null ? "—" : `${monitor.lastResponseTimeMs} ms`}</p></div><div className="card p-4"><p className="text-[11px] text-[var(--muted)]">Check interval</p><p className="mt-1.5 text-[20px] font-semibold">{monitor.intervalSeconds} <span className="text-[12px] font-normal text-[var(--muted)]">seconds</span></p></div></div>
    <div className="grid gap-4 xl:grid-cols-2"><section className="card p-4"><h2 className="mb-2 text-[13px] font-semibold">Check success history</h2><CheckChart checks={monitor.checks} dataKey="successPercent" color="#35c36a" label="Successful check" /></section><section className="card p-4"><h2 className="mb-2 text-[13px] font-semibold">Response time history</h2><CheckChart checks={monitor.checks} dataKey="responseTimeMs" color="#8e80ff" label="Response time" /></section></div>
    <div className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_.8fr]"><section className="card overflow-hidden"><div className="border-b border-[var(--line)] px-4 py-3"><h2 className="text-[13px] font-semibold">Recent checks</h2><p className="mt-1 text-[10px] text-[var(--muted)]">Only completed checks from the database are shown.</p></div>{monitor.checks.length ? <div className="overflow-x-auto"><table className="w-full min-w-[470px] text-left"><thead><tr className="h-9 text-[10px] uppercase tracking-wide text-[var(--muted)]"><th className="px-4">Checked</th><th className="px-3">Result</th><th className="px-3">HTTP code</th><th className="px-4">Response</th></tr></thead><tbody>{monitor.checks.map((check) => <tr key={check.id} className="h-10 border-t border-[var(--line)] text-[11px]"><td className="px-4 text-[var(--muted)]">{formatDate(check.checkedAt)}</td><td className={`px-3 ${check.success ? "text-emerald-500" : "text-red-500"}`}>{check.success ? "Success" : check.errorCode ?? "Failed"}{check.errorDetails && <span className="mt-0.5 block max-w-[260px] truncate text-[9px] text-[var(--muted)]">{check.errorDetails}</span>}</td><td className="px-3">{check.statusCode ?? "—"}</td><td className="px-4">{check.responseTimeMs === null ? "—" : `${check.responseTimeMs} ms`}</td></tr>)}</tbody></table></div> : <EmptyState title="No checks recorded" description="Run a manual check to start collecting real response history." />}</section>
      <div className="space-y-4"><section className="card p-4"><h2 className="text-[13px] font-semibold">Configuration</h2><dl className="mt-3 space-y-3 text-[11px]"><div className="flex justify-between"><dt className="text-[var(--muted)]">Method</dt><dd>{monitor.method}</dd></div><div className="flex justify-between gap-3"><dt className="text-[var(--muted)]">Expected status codes</dt><dd>{monitor.expectedStatusCodes.join(", ")}</dd></div><div className="flex justify-between"><dt className="text-[var(--muted)]">Timeout</dt><dd>{monitor.timeoutMs} ms</dd></div><div className="flex justify-between gap-3"><dt className="text-[var(--muted)]">Created</dt><dd>{formatDate(monitor.createdAt)}</dd></div><div className="flex justify-between gap-3"><dt className="text-[var(--muted)]">Updated</dt><dd>{formatDate(monitor.updatedAt)}</dd></div><div className="flex justify-between gap-3"><dt className="text-[var(--muted)]">Last checked</dt><dd>{formatDate(monitor.lastCheckedAt)}</dd></div><div className="flex justify-between gap-3"><dt className="text-[var(--muted)]">Custom headers</dt><dd>Encrypted · not displayed</dd></div></dl></section><section className="card p-4"><h2 className="text-[13px] font-semibold">Incident history</h2>{monitor.incidents.length ? monitor.incidents.map((incident) => <Link key={incident.id} href={`/dashboard/incidents/${incident.id}`} className="mt-3 flex items-center justify-between gap-2 text-[11px] hover:text-[var(--accent)]"><span className="truncate">{incident.title}</span><StatusBadge value={incident.status} /></Link>) : <p className="mt-3 text-[11px] text-[var(--muted)]">No related incidents.</p>}</section></div>
    </div>
    <Dialog open={editing} onClose={() => setEditing(false)} title="Edit monitor" description="Sensitive headers are encrypted and never returned in monitor API responses." wide><MonitorForm monitor={monitor} onSave={save} onClose={() => setEditing(false)} /></Dialog>
  </div>;
}

export function DatabaseMonitorCreateScreen() {
  const router = useRouter();
  const { notify } = useDemoStore();
  const [error, setError] = useState("");
  async function create(value: MonitorInput) {
    try {
      const monitor = await apiRequest<MonitorRecord>("/api/v1/monitors", { method: "POST", body: JSON.stringify(value) });
      notify("Monitor created.");
      router.push(`/dashboard/monitors/${monitor.id}`);
    } catch (createError) {
      const message = createError instanceof Error ? createError.message : "The monitor could not be created.";
      setError(message);
      throw createError;
    }
  }
  return <div><div className="mb-5"><Link href="/dashboard/monitors" className="text-[11px] text-[var(--muted)]">← All monitors</Link></div><PageHeader eyebrow="Workspace" title="Add monitor" description="Only public HTTP and HTTPS destinations are allowed." />{error && <p role="alert" className="mb-3 text-[12px] text-red-500">{error}</p>}<section className="card max-w-3xl p-4 md:p-6"><MonitorForm onSave={create} onClose={() => router.push("/dashboard/monitors")} /></section></div>;
}
