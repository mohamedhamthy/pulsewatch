import { notFound } from "next/navigation";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkUptimePercent } from "@/lib/analytics";

type PublicMonitor = { id: string; name: string; status: string };
type CheckDay = { monitorId: string; bucket: Date; checks: number; successes: number };

function statusLabel(status: string) {
  if (status === "Operational") return "Operational";
  if (status === "Down") return "Major outage";
  if (status === "Degraded") return "Degraded performance";
  if (status === "Paused") return "Monitoring paused";
  return "No recent data";
}

function statusColor(status: string) {
  if (status === "Operational") return "bg-emerald-500";
  if (status === "Down") return "bg-red-500";
  if (status === "Degraded") return "bg-amber-500";
  return "bg-slate-400";
}

export async function PublicStatusPage({ slug }: { slug: string }) {
  await connection();
  const page = await prisma.statusPage.findFirst({
    where: { slug, isPublic: true },
    select: {
      teamId: true,
      name: true,
      description: true,
      brandName: true,
      brandColor: true,
      monitors: {
        orderBy: { position: "asc" },
        select: { monitor: { select: { id: true, name: true, status: true, teamId: true } } },
      },
    },
  });
  if (!page) notFound();

  const monitors: PublicMonitor[] = page.monitors
    .filter(({ monitor }) => monitor.teamId === page.teamId)
    .map(({ monitor }) => ({ id: monitor.id, name: monitor.name, status: monitor.status }));
  const monitorIds = monitors.map((monitor) => monitor.id);
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 7);
  const [checkDays, incidents] = await Promise.all([
    monitorIds.length ? prisma.$queryRaw<CheckDay[]>`
      SELECT
        c."monitorId",
        date_trunc('day', c."checkedAt" AT TIME ZONE 'UTC', 'UTC') AS "bucket",
        COUNT(*)::int AS "checks",
        COUNT(*) FILTER (WHERE c."success")::int AS "successes"
      FROM "MonitorCheck" c
      INNER JOIN "Monitor" m ON m."id" = c."monitorId"
      INNER JOIN "StatusPageMonitor" spm ON spm."monitorId" = m."id"
      WHERE spm."statusPageId" IN (
        SELECT id FROM "StatusPage" WHERE slug = ${slug} AND "isPublic" = true
      )
        AND m."teamId" = ${page.teamId}
        AND c."checkedAt" >= ${sevenDaysAgo}
      GROUP BY c."monitorId", "bucket"
      ORDER BY "bucket" ASC
    ` : Promise.resolve([]),
    monitorIds.length ? prisma.incident.findMany({
      where: {
        teamId: page.teamId,
        monitorId: { in: monitorIds },
        OR: [{ startedAt: { gte: sevenDaysAgo } }, { resolvedAt: null }, { resolvedAt: { gte: sevenDaysAgo } }],
      },
      orderBy: { startedAt: "desc" },
      take: 10,
      select: {
        id: true,
        title: true,
        status: true,
        severity: true,
        startedAt: true,
        resolvedAt: true,
        updates: {
          where: { isPublic: true },
          orderBy: { createdAt: "asc" },
          take: 20,
          select: { status: true, message: true, createdAt: true },
        },
      },
    }) : Promise.resolve([]),
  ]);
  const checksByMonitor = new Map<string, CheckDay[]>();
  for (const check of checkDays) {
    const records = checksByMonitor.get(check.monitorId) ?? [];
    records.push(check);
    checksByMonitor.set(check.monitorId, records);
  }
  const serviceStatuses = monitors.map((monitor) => monitor.status);
  const overall = serviceStatuses.length === 0
    ? "No services configured"
    : serviceStatuses.includes("Down")
      ? "Service disruption"
      : serviceStatuses.includes("Degraded")
        ? "Partial service disruption"
        : serviceStatuses.every((status) => status === "Paused")
          ? "Monitoring paused"
          : serviceStatuses.includes("Unknown")
            ? "Status data is incomplete"
            : serviceStatuses.includes("Paused")
              ? "Some monitoring is paused"
              : "All systems operational";
  const overallColor = overall === "All systems operational"
    ? "text-emerald-700"
    : overall.includes("disruption")
      ? "text-red-700"
      : overall === "Some monitoring is paused" || overall === "Monitoring paused" || overall === "No services configured"
        ? "text-slate-600"
        : "text-amber-700";

  return (
    <main className="min-h-screen bg-[#f7f8fa] px-4 py-10 text-[#17191d] sm:px-6">
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-lg text-sm font-bold text-white" style={{ backgroundColor: page.brandColor ?? "#17191d" }}>
            {(page.brandName || page.name).slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{page.brandName || page.name}</p>
            {page.brandName && <p className="truncate text-[10px] text-slate-500">{page.name}</p>}
          </div>
          <span className="ml-auto rounded-full border border-slate-200 bg-white px-2 py-1 text-[9px] font-semibold text-slate-500">PUBLIC STATUS</span>
        </header>
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5 sm:p-7">
          <div className={`flex items-center gap-3 text-[14px] font-semibold ${overallColor}`}>
            <span className={`h-2.5 w-2.5 rounded-full ${overall === "All systems operational" ? "bg-emerald-500" : overall.includes("disruption") ? "bg-red-500" : overall === "No services configured" ? "bg-slate-400" : "bg-amber-500"}`} />
            {overall}
          </div>
          {page.description && <p className="mt-2 text-[11px] leading-5 text-slate-500">{page.description}</p>}
          <p className="mt-4 text-[10px] text-slate-400">Current status is based on the latest persisted monitor state.</p>
        </section>
        <section className="mt-5 rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-5 py-4"><h2 className="text-[13px] font-semibold">Services</h2></div>
          {monitors.length ? monitors.map((monitor) => {
            const records = checksByMonitor.get(monitor.id) ?? [];
            const checks = records.reduce((sum, item) => sum + item.checks, 0);
            const successes = records.reduce((sum, item) => sum + item.successes, 0);
            const uptime = checkUptimePercent(checks, successes);
            return (
              <div key={monitor.id} className="flex items-center gap-3 border-b border-slate-100 px-5 py-3 last:border-0">
                <span className={`h-2 w-2 rounded-full ${statusColor(monitor.status)}`} />
                <span className="min-w-0 flex-1 truncate text-[12px] font-medium">{monitor.name}</span>
                <span className="text-right text-[10px] text-slate-500">{uptime === null ? "No 7-day check data" : `${uptime.toFixed(2)}% check success`}</span>
                <span className="min-w-24 text-right text-[10px] font-medium">{statusLabel(monitor.status)}</span>
              </div>
            );
          }) : <p className="p-5 text-[11px] text-slate-500">No services are listed.</p>}
        </section>
        <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-[13px] font-semibold">Recorded check history</h2>
          <p className="mt-1 text-[10px] text-slate-500">Last 7 days · successful checks divided by checks recorded in each UTC day</p>
          {monitors.length ? <div className="mt-4 space-y-4">{monitors.map((monitor) => {
            const dayData = new Map((checksByMonitor.get(monitor.id) ?? []).map((item) => [item.bucket.toISOString().slice(0, 10), item]));
            return (
              <div key={monitor.id}>
                <p className="mb-2 text-[10px] font-medium text-slate-600">{monitor.name}</p>
                <div className="grid grid-cols-7 gap-1.5" aria-label={`${monitor.name} seven-day check history`}>
                  {Array.from({ length: 7 }, (_, index) => {
                    const date = new Date();
                    date.setUTCHours(0, 0, 0, 0);
                    date.setUTCDate(date.getUTCDate() - (6 - index));
                    const day = date.toISOString().slice(0, 10);
                    const record = dayData.get(day);
                    const uptime = record ? checkUptimePercent(record.checks, record.successes) : null;
                    return <div key={day} title={`${day}: ${uptime === null ? "No checks recorded" : `${uptime.toFixed(2)}% check success`}`} className={`h-3 rounded-sm ${uptime === null ? "bg-slate-200" : uptime >= 99 ? "bg-emerald-500" : uptime >= 95 ? "bg-amber-400" : "bg-red-500"}`} />;
                  })}
                </div>
                <div className="mt-1 grid grid-cols-7 text-center text-[8px] text-slate-400">
                  {Array.from({ length: 7 }, (_, index) => {
                    const date = new Date();
                    date.setUTCHours(0, 0, 0, 0);
                    date.setUTCDate(date.getUTCDate() - (6 - index));
                    return <span key={index}>{date.toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" })}</span>;
                  })}
                </div>
              </div>
            );
          })}</div> : <p className="mt-3 text-[11px] text-slate-500">No monitors are included.</p>}
        </section>
        <section className="mt-5 rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-5 py-4"><h2 className="text-[13px] font-semibold">Recent incidents</h2></div>
          {incidents.length ? incidents.map((incident) => (
            <article key={incident.id} className="border-b border-slate-100 px-5 py-4 last:border-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold">{incident.title}</h3>
                <span className="text-[10px] text-slate-500">{incident.status} · {incident.severity}</span>
              </div>
              <p className="mt-1 text-[9px] text-slate-500">Started {incident.startedAt.toLocaleString()}{incident.resolvedAt ? ` · Resolved ${incident.resolvedAt.toLocaleString()}` : ""}</p>
              {incident.updates.map((update, index) => <p key={`${incident.id}-${index}`} className="mt-2 border-l-2 border-slate-200 pl-2 text-[10px] leading-4 text-slate-600">{update.message} <span className="text-slate-400">· {update.createdAt.toLocaleString()}</span></p>)}
            </article>
          )) : <p className="p-5 text-[11px] text-slate-500">No recent incidents for these services.</p>}
        </section>
        <p className="mt-6 text-center text-[10px] text-slate-400">Status page powered by PulseWatch</p>
      </div>
    </main>
  );
}
