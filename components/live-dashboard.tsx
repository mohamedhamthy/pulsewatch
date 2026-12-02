"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, Bell, CircleCheck, RefreshCw, Timer } from "lucide-react";
import { Button, EmptyState, PageHeader, Skeleton, StatusBadge } from "@/components/demo-ui";

type Monitor = {
  id: string;
  name: string;
  url: string;
  status: string;
  uptimePercent: number | null;
  lastResponseTimeMs: number | null;
  lastCheckedAt: string | null;
};

type Incident = {
  id: string;
  title: string;
  status: string;
  severity: string;
  startedAt: string;
  monitor: { name: string } | null;
};

type LiveState = {
  monitors: Monitor[];
  incidents: Incident[];
  monitorTotal: number;
  incidentTotal: number;
};

async function loadDashboard(): Promise<LiveState> {
  const [monitorResponse, incidentResponse] = await Promise.all([
    fetch("/api/v1/monitors?page=1&pageSize=100", { cache: "no-store" }),
    fetch("/api/v1/incidents?page=1&pageSize=10", { cache: "no-store" }),
  ]);
  const [monitorBody, incidentBody] = await Promise.all([monitorResponse.json(), incidentResponse.json()]);
  if (!monitorResponse.ok || !incidentResponse.ok) {
    throw new Error(monitorBody.error?.message ?? incidentBody.error?.message ?? "Dashboard data could not be loaded.");
  }
  return {
    monitors: monitorBody.data,
    incidents: incidentBody.data,
    monitorTotal: monitorBody.meta?.total ?? monitorBody.data.length,
    incidentTotal: incidentBody.meta?.activeCount ?? 0,
  };
}

export function LiveDashboard() {
  const [state, setState] = useState<LiveState>({ monitors: [], incidents: [], monitorTotal: 0, incidentTotal: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [realtime, setRealtime] = useState<"connecting" | "connected" | "offline">("connecting");
  const refresh = useCallback(async (background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);
    try {
      setState(await loadDashboard());
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Dashboard data could not be loaded.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void refresh();
    });
    const onRealtime = (event: Event) => {
      const detail = (event as CustomEvent<{ eventName: string }>).detail;
      if (detail?.eventName !== "notification:created") void refresh(true);
    };
    const onStatus = (event: Event) => {
      const detail = (event as CustomEvent<{ connected: boolean; configured: boolean }>).detail;
      setRealtime(!detail?.configured ? "offline" : detail.connected ? "connected" : "connecting");
    };
    window.addEventListener("pulsewatch:realtime", onRealtime);
    window.addEventListener("pulsewatch:realtime-status", onStatus);
    return () => {
      active = false;
      window.removeEventListener("pulsewatch:realtime", onRealtime);
      window.removeEventListener("pulsewatch:realtime-status", onStatus);
    };
  }, [refresh]);

  const operational = state.monitors.filter((monitor) => monitor.status === "Operational").length;
  const down = state.monitors.filter((monitor) => monitor.status === "Down").length;
  const uptimeValues = state.monitors.flatMap((monitor) => monitor.uptimePercent === null ? [] : [monitor.uptimePercent]);
  const averageUptime = uptimeValues.length ? uptimeValues.reduce((sum, value) => sum + value, 0) / uptimeValues.length : null;
  const responseValues = state.monitors.flatMap((monitor) => monitor.lastResponseTimeMs === null ? [] : [monitor.lastResponseTimeMs]);
  const averageResponse = responseValues.length ? Math.round(responseValues.reduce((sum, value) => sum + value, 0) / responseValues.length) : null;

  return <div>
    <PageHeader eyebrow="Workspace" title="Overview" description="Live service health and recent incident activity."
      actions={<><span className={`mr-2 inline-flex items-center gap-1.5 text-[10px] ${realtime === "connected" ? "text-emerald-500" : "text-[var(--muted)]"}`}><span className={`h-1.5 w-1.5 rounded-full ${realtime === "connected" ? "bg-emerald-500" : "bg-slate-400"}`} />{realtime === "connected" ? "Live updates" : "Realtime offline"}</span><Button onClick={() => void refresh(true)} disabled={refreshing}><RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />Refresh</Button></>} />
    {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-[12px] text-red-500">{error}</p>}
    {loading ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-24" />)}</div> : <>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <Metric title="Total monitors" value={state.monitorTotal.toString()} icon={Activity} />
        <Metric title="Operational" value={`${operational}`} icon={CircleCheck} />
        <Metric title="Down" value={`${down}`} icon={AlertTriangle} />
        <Metric title="Overall uptime" value={averageUptime === null ? "—" : `${averageUptime.toFixed(2)}%`} icon={CircleCheck} />
        <Metric title="Avg. response" value={averageResponse === null ? "—" : `${averageResponse} ms`} icon={Timer} />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_.8fr]">
        <section className="card overflow-hidden">
          <div className="flex h-14 items-center justify-between border-b border-[var(--line)] px-4"><h2 className="text-[14px] font-semibold">Monitor status</h2><Link href="/dashboard/monitors" className="text-[11px] text-[var(--accent)]">View all</Link></div>
          {state.monitors.length ? <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left"><thead><tr className="h-9 border-b border-[var(--line)] text-[10px] uppercase text-[var(--muted)]"><th className="px-4">Monitor</th><th>Status</th><th>Response</th><th>Uptime</th><th className="px-4">Last checked</th></tr></thead><tbody>{state.monitors.slice(0, 10).map((monitor) => <tr key={monitor.id} className="h-12 border-b border-[var(--line)] last:border-0"><td className="px-4"><Link className="block truncate text-[12px] font-medium" href={`/dashboard/monitors/${monitor.id}`}>{monitor.name}</Link><span className="block max-w-[220px] truncate text-[10px] text-[var(--muted)]">{monitor.url}</span></td><td><StatusBadge value={monitor.status} /></td><td className="text-[11px]">{monitor.lastResponseTimeMs === null ? "—" : `${monitor.lastResponseTimeMs} ms`}</td><td className="text-[11px]">{monitor.uptimePercent === null ? "—" : `${monitor.uptimePercent.toFixed(2)}%`}</td><td className="px-4 text-[10px] text-[var(--muted)]">{monitor.lastCheckedAt ? new Date(monitor.lastCheckedAt).toLocaleString() : "Never"}</td></tr>)}</tbody></table></div> : <EmptyState title="No monitors yet" description="Create a monitor to start tracking service availability." action={<Link href="/dashboard/monitors/new" className="text-[12px] text-[var(--accent)]">Add a monitor</Link>} />}
        </section>
        <section className="card overflow-hidden">
          <div className="flex h-14 items-center justify-between border-b border-[var(--line)] px-4"><h2 className="text-[14px] font-semibold">Recent incidents</h2><Link href="/dashboard/incidents" className="text-[11px] text-[var(--accent)]">{state.incidentTotal} active</Link></div>
          {state.incidents.length ? <div className="divide-y divide-[var(--line)]">{state.incidents.slice(0, 8).map((incident) => <Link key={incident.id} href={`/dashboard/incidents/${incident.id}`} className="flex items-start gap-3 p-4 hover:bg-[var(--background)]"><Bell size={14} className="mt-0.5 shrink-0 text-[var(--muted)]" /><span className="min-w-0 flex-1"><span className="block truncate text-[12px] font-semibold">{incident.title}</span><span className="mt-1 block text-[10px] text-[var(--muted)]">{incident.monitor?.name ?? "Monitor removed"} · {incident.status} · {new Date(incident.startedAt).toLocaleString()}</span></span><StatusBadge value={incident.severity} /></Link>)}</div> : <EmptyState title="No incidents" description="Incidents will appear here when an outage is detected." />}
        </section>
      </div>
    </>}
  </div>;
}

function Metric({ title, value, icon: Icon }: { title: string; value: string; icon: typeof Activity }) {
  return <div className="card min-w-0 p-4"><div className="flex items-center justify-between"><span className="text-[11px] text-[var(--muted)]">{title}</span><Icon size={15} className="text-[var(--muted)]" /></div><p className="mt-3 truncate text-xl font-semibold">{value}</p></div>;
}
