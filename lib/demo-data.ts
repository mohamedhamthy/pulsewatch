import type { Incident, Monitor, NotificationItem, StatusPage } from "@/lib/types";

export const uptimeData = [
  { time: "Mon", uptime: 99.92, response: 228 },
  { time: "Tue", uptime: 99.98, response: 216 },
  { time: "Wed", uptime: 99.89, response: 252 },
  { time: "Thu", uptime: 99.95, response: 235 },
  { time: "Fri", uptime: 99.97, response: 204 },
  { time: "Sat", uptime: 100, response: 198 },
  { time: "Sun", uptime: 99.96, response: 224 },
];

export const demoMonitors: Monitor[] = [
  { id: "api", name: "Production API", url: "https://api.pulsewatch.io/health", method: "GET", type: "HTTPS", status: "Operational", uptime: 99.99, responseTime: 184, interval: 60, lastChecked: "12 sec ago", createdAt: "Sep 12, 2025" },
  { id: "web", name: "Marketing Website", url: "https://pulsewatch.io", method: "GET", type: "HTTPS", status: "Operational", uptime: 99.97, responseTime: 226, interval: 60, lastChecked: "18 sec ago", createdAt: "Sep 10, 2025" },
  { id: "app", name: "Web Application", url: "https://app.pulsewatch.io", method: "GET", type: "HTTPS", status: "Operational", uptime: 99.94, responseTime: 291, interval: 120, lastChecked: "24 sec ago", createdAt: "Sep 8, 2025" },
  { id: "docs", name: "Developer Docs", url: "https://docs.pulsewatch.io", method: "GET", type: "HTTPS", status: "Degraded", uptime: 99.81, responseTime: 842, interval: 300, lastChecked: "31 sec ago", createdAt: "Sep 4, 2025" },
  { id: "worker", name: "Jobs API", url: "https://jobs.pulsewatch.io/health", method: "GET", type: "HTTP", status: "Down", uptime: 98.42, responseTime: 0, interval: 60, lastChecked: "1 min ago", createdAt: "Aug 28, 2025" },
  { id: "cdn", name: "Asset CDN", url: "https://cdn.pulsewatch.io", method: "HEAD", type: "HTTPS", status: "Operational", uptime: 99.98, responseTime: 96, interval: 300, lastChecked: "42 sec ago", createdAt: "Aug 17, 2025" },
];

export const demoIncidents: Incident[] = [
  { id: "inc-1042", title: "Elevated API latency", status: "Monitoring", severity: "Minor", monitorId: "api", startedAt: "2026-12-01T08:43:00.000Z", updatedAt: "18 min ago", durationMinutes: 42, timeline: [{ id: "it-1", status: "Investigating", message: "We are investigating elevated latency on the Production API.", createdAt: "2026-12-01T08:43:00.000Z" }, { id: "it-2", status: "Identified", message: "A database connection pool saturation has been identified.", createdAt: "2026-12-01T09:04:00.000Z" }, { id: "it-3", status: "Monitoring", message: "Capacity has been increased. We are monitoring recovery.", createdAt: "2026-12-01T09:07:00.000Z" }] },
  { id: "inc-1041", title: "CDN configuration issue", status: "Resolved", severity: "Major", monitorId: "cdn", startedAt: "2026-11-30T08:12:00.000Z", updatedAt: "Yesterday", durationMinutes: 72, timeline: [{ id: "it-4", status: "Investigating", message: "Investigating elevated CDN error rates.", createdAt: "2026-11-30T08:12:00.000Z" }, { id: "it-5", status: "Resolved", message: "Configuration rolled back and CDN traffic recovered.", createdAt: "2026-11-30T09:24:00.000Z" }] },
  { id: "inc-1039", title: "Intermittent auth failures", status: "Resolved", severity: "Minor", monitorId: "app", startedAt: "2026-11-24T14:00:00.000Z", updatedAt: "Nov 24", durationMinutes: 28, timeline: [{ id: "it-6", status: "Investigating", message: "Investigating intermittent authentication failures.", createdAt: "2026-11-24T14:00:00.000Z" }, { id: "it-7", status: "Resolved", message: "Identity provider recovered; all checks are passing.", createdAt: "2026-11-24T14:28:00.000Z" }] },
];

export const demoNotifications: NotificationItem[] = [
  { id: "n-1", title: "Elevated API latency", description: "Production API is experiencing slower than usual responses.", category: "Incident", createdAt: "18 minutes ago", read: false, incidentId: "inc-1042" },
  { id: "n-2", title: "CDN configuration issue resolved", description: "Asset CDN has returned to normal operation.", category: "Recovery", createdAt: "Yesterday", read: false, incidentId: "inc-1041" },
  { id: "n-3", title: "Weekly uptime report is ready", description: "Your services achieved 99.96% uptime this week.", category: "Report", createdAt: "2 days ago", read: true },
  { id: "n-4", title: "New monitor added", description: "Jobs API has been added to your workspace.", category: "Monitor", createdAt: "3 days ago", read: true },
];

export const demoStatusPages: StatusPage[] = [
  { id: "sp-main", name: "PulseWatch System Status", slug: "pulsewatch", description: "Live status and incident updates for PulseWatch services.", visibility: "Public", monitorIds: ["api", "web", "app", "docs"], createdAt: "Sep 14, 2025" },
  { id: "sp-api", name: "API Status", slug: "api-status", description: "Availability and incidents for our public API.", visibility: "Private", monitorIds: ["api", "worker"], createdAt: "Sep 20, 2025" },
];
