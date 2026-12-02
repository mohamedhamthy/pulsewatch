"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import { Button, EmptyState, PageHeader, Select, Skeleton } from "@/components/demo-ui";

type Range = "24h" | "7d" | "30d" | "90d";
type MonitorOption = { id: string; name: string; status: string };
type TimelinePoint = {
  bucket: string;
  checks: number;
  successfulChecks: number;
  uptimePercent: number | null;
  averageResponseMs: number | null;
  downtimeMinutes: number;
  incidentCount: number;
};
type AnalyticsData = {
  range: Range;
  generatedAt: string;
  monitorOptions: MonitorOption[];
  rangeUptime: Record<Range, { checks: number; successfulChecks: number; uptimePercent: number | null }>;
  summary: {
    checks: number;
    successfulChecks: number;
    uptimePercent: number | null;
    averageResponseMs: number | null;
    minimumResponseMs: number | null;
    maximumResponseMs: number | null;
    downtimeMinutes: number;
    incidentCount: number;
    activeIncidentCount: number;
  };
  monitors: (MonitorOption & {
    checks: number;
    successes: number;
    averageResponseMs: number | null;
    uptimePercent: number | null;
  })[];
  timeline: TimelinePoint[];
};

const rangeOptions: { value: Range; label: string }[] = [
  { value: "24h", label: "24 hours" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
];
const tooltipStyle = { backgroundColor: "var(--card)", border: "1px solid var(--line)", borderRadius: "10px", color: "var(--foreground)", fontSize: "11px" };

async function loadAnalytics(range: Range, monitorId: string): Promise<AnalyticsData> {
  const params = new URLSearchParams({ range });
  if (monitorId) params.set("monitorId", monitorId);
  const response = await fetch(`/api/v1/analytics?${params}`, { cache: "no-store" });
  const result = await response.json() as { data?: AnalyticsData; error?: { message?: string } };
  if (!response.ok || !result.data) throw new Error(result.error?.message ?? "Analytics could not be loaded.");
  return result.data;
}

function csvCell(value: string | number | null) {
  const text = value === null ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function AnalyticsScreen() {
  const [range, setRange] = useState<Range>("7d");
  const [monitorId, setMonitorId] = useState("");
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async (background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);
    try {
      setData(await loadAnalytics(range, monitorId));
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Analytics could not be loaded.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [monitorId, range]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => { if (active) void refresh(); });
    return () => { active = false; };
  }, [refresh]);

  const chartData = useMemo(() => data?.timeline.map((point) => ({
    ...point,
    label: new Date(point.bucket).toLocaleString([], range === "24h"
      ? { hour: "numeric", minute: "2-digit" }
      : { month: "short", day: "numeric" }),
  })) ?? [], [data, range]);

  function exportCsv() {
    if (!data) return;
    const header = ["Timestamp (UTC)", "Checks", "Successful checks", "Check uptime (%)", "Average response (ms)", "Incident downtime (monitor-minutes)", "Incidents started"];
    const rows = data.timeline.map((point) => [
      point.bucket,
      point.checks,
      point.successfulChecks,
      point.uptimePercent,
      point.averageResponseMs,
      Number(point.downtimeMinutes.toFixed(2)),
      point.incidentCount,
    ]);
    const content = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `pulsewatch-analytics-${range}${monitorId ? `-${monitorId}` : ""}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const summary = data?.summary;
  return <div>
    <PageHeader eyebrow="Workspace" title="Analytics" description="Reliability metrics calculated from persisted monitor checks and incident intervals."
      actions={<><Button onClick={() => void refresh(true)} disabled={loading || refreshing}><RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />Refresh</Button><Button onClick={exportCsv} disabled={!data}><Download size={14} />Export CSV</Button></>} />
    <div className="mb-4 flex flex-col gap-3 rounded-xl border border-[var(--line)] bg-[var(--card)] p-3 sm:flex-row sm:items-center">
      <label className="flex items-center gap-2 text-[11px] text-[var(--muted)]">Time range
        <Select value={range} onChange={(event) => setRange(event.target.value as Range)} aria-label="Analytics time range">{rangeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</Select>
      </label>
      <label className="flex items-center gap-2 text-[11px] text-[var(--muted)]">Monitor
        <Select value={monitorId} onChange={(event) => setMonitorId(event.target.value)} aria-label="Filter analytics by monitor"><option value="">All workspace monitors</option>{data?.monitorOptions.map((monitor) => <option key={monitor.id} value={monitor.id}>{monitor.name}</option>)}</Select>
      </label>
      {data && <p className="ml-auto text-[10px] text-[var(--muted)]">Updated {new Date(data.generatedAt).toLocaleTimeString()}</p>}
    </div>
    {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-[12px] text-red-500">{error}</p>}
    {loading && !data ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-24" />)}</div> : data && <>
      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {rangeOptions.map(({ value, label }) => {
          const item = data.rangeUptime[value];
          return <section key={value} className="card p-4"><div className="flex items-center justify-between"><span className="text-[11px] text-[var(--muted)]">{label} check uptime</span><TrendingUp size={15} className="text-[var(--accent)]" /></div><p className="mt-2 text-[22px] font-semibold">{item.uptimePercent === null ? "—" : `${item.uptimePercent.toFixed(3)}%`}</p><p className="mt-1 text-[10px] text-[var(--muted)]">{item.checks ? `${item.successfulChecks} of ${item.checks} recorded checks` : "No checks recorded in this period"}</p></section>;
        })}
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-6">
        {[
          { label: "Selected-range uptime", value: summary?.uptimePercent === null || summary?.uptimePercent === undefined ? "—" : `${summary.uptimePercent.toFixed(3)}%`, note: `${summary?.checks ?? 0} recorded checks`, icon: TrendingUp },
          { label: "Average response", value: summary?.averageResponseMs === null || summary?.averageResponseMs === undefined ? "—" : `${Math.round(summary.averageResponseMs)} ms`, note: "Recorded response samples", icon: TrendingDown },
          { label: "Minimum response", value: summary?.minimumResponseMs === null || summary?.minimumResponseMs === undefined ? "—" : `${summary.minimumResponseMs} ms`, note: "Recorded response samples", icon: TrendingDown },
          { label: "Maximum response", value: summary?.maximumResponseMs === null || summary?.maximumResponseMs === undefined ? "—" : `${summary.maximumResponseMs} ms`, note: "Recorded response samples", icon: TrendingUp },
          { label: "Incident downtime", value: `${(summary?.downtimeMinutes ?? 0).toFixed(1)} min`, note: "Monitor-minutes, from incidents", icon: TrendingDown },
          { label: "Incidents started", value: String(summary?.incidentCount ?? 0), note: `${summary?.activeIncidentCount ?? 0} currently active`, icon: TrendingUp },
        ].map(({ label, value, note, icon: Icon }) => <section key={label} className="card p-4"><div className="flex items-center justify-between"><span className="text-[10px] text-[var(--muted)]">{label}</span><Icon size={14} className="text-[var(--muted)]" /></div><p className="mt-2 text-[19px] font-semibold">{value}</p><p className="mt-1 text-[9px] text-[var(--muted)]">{note}</p></section>)}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <section className="card p-4"><div className="mb-3"><h2 className="text-[13px] font-semibold">Recorded check uptime</h2><p className="mt-1 text-[10px] text-[var(--muted)]">Successful checks ÷ all checks recorded in each bucket</p></div>{summary?.checks ? <div className="h-[250px]"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}><defs><linearGradient id="analyticsUptime" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7968ed" stopOpacity={0.24} /><stop offset="100%" stopColor="#7968ed" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" tick={{ fill: "var(--muted)", fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis domain={[0, 100]} tick={{ fill: "var(--muted)", fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(value) => `${value}%`} /><Tooltip contentStyle={tooltipStyle} formatter={(value) => [value === null ? "No checks" : `${Number(value).toFixed(3)}%`, "Check uptime"]} /><Legend wrapperStyle={{ fontSize: 10 }} /><Area connectNulls={false} name="Check uptime" dataKey="uptimePercent" type="monotone" stroke="#7968ed" strokeWidth={2} fill="url(#analyticsUptime)" /></AreaChart></ResponsiveContainer></div> : <EmptyState title="No check data for this range" description="Uptime is unavailable until checks have been recorded." />}</section>
        <section className="card p-4"><div className="mb-3"><h2 className="text-[13px] font-semibold">Response time trend</h2><p className="mt-1 text-[10px] text-[var(--muted)]">Average response time for recorded responses</p></div>{chartData.some((point) => point.averageResponseMs !== null) ? <div className="h-[250px]"><ResponsiveContainer width="100%" height="100%"><LineChart data={chartData} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}><CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" tick={{ fill: "var(--muted)", fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: "var(--muted)", fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(value) => `${value}ms`} /><Tooltip contentStyle={tooltipStyle} formatter={(value) => [value === null ? "No response sample" : `${Math.round(Number(value))} ms`, "Average response"]} /><Legend wrapperStyle={{ fontSize: 10 }} /><Line connectNulls={false} name="Average response" dataKey="averageResponseMs" type="monotone" stroke="#26a269" strokeWidth={2} dot={{ r: 2 }} /></LineChart></ResponsiveContainer></div> : <EmptyState title="No response samples" description="Response-time trends appear after checks with measured response times." />}</section>
        <section className="card p-4"><div className="mb-3"><h2 className="text-[13px] font-semibold">Incident downtime</h2><p className="mt-1 text-[10px] text-[var(--muted)]">Overlapping incident intervals are merged per monitor</p></div>{chartData.some((point) => point.downtimeMinutes > 0) ? <div className="h-[230px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}><CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" tick={{ fill: "var(--muted)", fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: "var(--muted)", fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} formatter={(value) => [`${Number(value).toFixed(1)} monitor-min`, "Incident downtime"]} /><Legend wrapperStyle={{ fontSize: 10 }} /><Bar name="Incident downtime" dataKey="downtimeMinutes" fill="#e2a348" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <EmptyState title="No incident downtime recorded" description="Downtime is calculated only from persisted incident intervals; missing checks are not assumed to be downtime." />}</section>
        <section className="card overflow-hidden"><div className="border-b border-[var(--line)] p-4"><h2 className="text-[13px] font-semibold">Monitor comparison</h2><p className="mt-1 text-[10px] text-[var(--muted)]">Recorded check uptime · selected range</p></div>{data.monitors.length ? <div className="overflow-x-auto"><table className="w-full min-w-[380px] text-left"><thead><tr className="h-9 text-[10px] uppercase text-[var(--muted)]"><th className="px-4">Monitor</th><th className="px-3">Check uptime</th><th className="px-4">Avg. response</th></tr></thead><tbody>{data.monitors.map((monitor) => <tr key={monitor.id} className="h-11 border-t border-[var(--line)] text-[11px]"><td className="px-4 font-medium">{monitor.name}</td><td className="px-3">{monitor.uptimePercent === null ? "No checks" : `${monitor.uptimePercent.toFixed(3)}%`}<span className="block text-[9px] text-[var(--muted)]">{monitor.successes} / {monitor.checks} checks</span></td><td className="px-4">{monitor.averageResponseMs === null ? "—" : `${Math.round(monitor.averageResponseMs)} ms`}</td></tr>)}</tbody></table></div> : <EmptyState title="No monitors" description="Add a monitor to compare recorded availability." />}</section>
        <section className="card p-4 xl:col-span-2"><div className="mb-3"><h2 className="text-[13px] font-semibold">Incident frequency</h2><p className="mt-1 text-[10px] text-[var(--muted)]">Incidents grouped by their recorded start time</p></div>{chartData.some((point) => point.incidentCount > 0) ? <div className="h-[220px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}><CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" tick={{ fill: "var(--muted)", fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: "var(--muted)", fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} formatter={(value) => [`${value}`, "Incidents started"]} /><Legend wrapperStyle={{ fontSize: 10 }} /><Bar name="Incidents started" dataKey="incidentCount" fill="#e35d6a" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <EmptyState title="No incidents started in this range" description="Incident counts use persisted incident start timestamps." />}</section>
      </div>
      <p className="mt-4 rounded-lg border border-[var(--line)] px-4 py-3 text-[10px] leading-5 text-[var(--muted)]">Methodology: uptime is successful persisted checks divided by all persisted checks in the selected window; it is not time-weighted and displays no value when there are no checks. Response statistics use recorded non-null response times. Downtime is the overlap of persisted incident intervals with the selected window, merged per monitor, and is reported in monitor-minutes. Missing checks do not imply downtime.</p>
    </>}
  </div>;
}
