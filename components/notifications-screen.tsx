"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bell, Check, CheckCheck, Mail, Settings2, ShieldAlert } from "lucide-react";
import { Button, EmptyState, PageHeader, Select, Skeleton } from "@/components/demo-ui";

type NotificationRow = {
  id: string;
  title: string;
  message: string;
  type: string;
  incidentId: string | null;
  createdAt: string;
  readAt: string | null;
  emailStatus: "NotRequested" | "Pending" | "Processing" | "Delivered" | "Failed";
};
export type NotificationPreferences = {
  emailEnabled: boolean;
  inAppEnabled: boolean;
  incidentAlerts: boolean;
  recoveryAlerts: boolean;
  emailProviderConfigured: boolean;
};

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const result = await response.json() as { data?: T; error?: { message?: string } };
  if (!response.ok || result.data === undefined) throw new Error(result.error?.message ?? "The request could not be completed.");
  return result.data;
}

export function NotificationsScreen() {
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const result = await requestJson<{ notifications: NotificationRow[]; unreadCount: number }>(`/api/v1/notifications?filter=${filter}&limit=100`);
      setNotifications(result.notifications);
      setUnreadCount(result.unreadCount);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Notifications could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void loadNotifications();
    });
    return () => { active = false; };
  }, [loadNotifications]);
  useEffect(() => {
    const handleEvent = () => { void loadNotifications(); };
    window.addEventListener("pulsewatch:realtime", handleEvent);
    return () => window.removeEventListener("pulsewatch:realtime", handleEvent);
  }, [loadNotifications]);

  async function markRead(id: string) {
    try {
      await requestJson(`/api/v1/notifications/${id}`, { method: "PATCH", body: JSON.stringify({ read: true }) });
      setNotifications((current) => filter === "Unread" ? current.filter((item) => item.id !== id) : current.map((item) => item.id === id ? { ...item, readAt: new Date().toISOString() } : item));
      setUnreadCount((count) => Math.max(0, count - 1));
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Notification could not be updated.");
    }
  }

  async function markAllRead() {
    try {
      await requestJson("/api/v1/notifications/read-all", { method: "POST" });
      setNotifications((current) => filter === "Unread" ? [] : current.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })));
      setUnreadCount(0);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Notifications could not be updated.");
    }
  }

  return <div>
    <PageHeader eyebrow="Workspace" title="Notifications" description="Review incident and recovery activity and manage delivery preferences." actions={<Button onClick={() => void markAllRead()} disabled={!unreadCount}><CheckCheck size={14} />Mark all as read</Button>} />
    {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-[12px] text-red-500">{error}</p>}
    <div className="grid gap-4 xl:grid-cols-[1.3fr_.7fr]">
      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--line)] p-3"><div><h2 className="text-[13px] font-semibold">Activity</h2><p className="mt-1 text-[10px] text-[var(--muted)]">{unreadCount} unread</p></div><Select value={filter} onChange={(event) => setFilter(event.target.value)}><option>All</option><option>Unread</option><option>Incident</option><option>Recovery</option><option>Monitor</option></Select></div>
        {loading ? <div className="space-y-3 p-4">{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-16" />)}</div> : notifications.length === 0 ? <EmptyState title="You're all caught up" description="No notifications match this filter." /> : <div className="divide-y divide-[var(--line)]">{notifications.map((item) => <article key={item.id} className={`flex gap-3 p-4 ${item.readAt ? "" : "bg-[var(--accent-soft)]/35"}`}><span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--background)] text-[var(--accent)]">{item.type === "Incident" ? <ShieldAlert size={16} /> : item.type === "Recovery" ? <Check size={16} /> : <Bell size={16} />}</span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-[12px] font-semibold">{item.title}{!item.readAt && <span className="ml-2 inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent)] align-middle" />}</h3><time className="text-[10px] text-[var(--muted)]">{new Date(item.createdAt).toLocaleString()}</time></div><p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">{item.message}</p><div className="mt-2 flex flex-wrap items-center gap-3"><span className="rounded-full bg-[var(--background)] px-2 py-0.5 text-[9px] text-[var(--muted)]">{item.type}</span>{item.incidentId && <Link href={`/dashboard/incidents/${item.incidentId}`} className="text-[10px] text-[var(--accent)]">View incident</Link>}{item.emailStatus !== "NotRequested" && <span className="text-[9px] text-[var(--muted)]">{emailStatusLabel(item.emailStatus)}</span>}</div></div>{!item.readAt && <button aria-label={`Mark ${item.title} as read`} onClick={() => void markRead(item.id)} className="self-start rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--card)]"><Check size={14} /></button>}</article>)}</div>}
      </section>
      <NotificationPreferencesPanel />
    </div>
  </div>;
}

function emailStatusLabel(status: NotificationRow["emailStatus"]) {
  if (status === "Pending" || status === "Processing") return "Email queued";
  if (status === "Delivered") return "Accepted by mail server";
  if (status === "Failed") return "Email delivery failed";
  return "";
}

export function NotificationPreferencesPanel({ compact = false }: { compact?: boolean }) {
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    void requestJson<NotificationPreferences>("/api/v1/notifications/preferences").then((value) => {
      if (active) setPreferences(value);
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : "Preferences could not be loaded.");
    });
    return () => { active = false; };
  }, []);

  async function toggle(key: keyof Omit<NotificationPreferences, "emailProviderConfigured">) {
    if (!preferences) return;
    setSaving(true);
    setError("");
    try {
      const updated = await requestJson<NotificationPreferences>("/api/v1/notifications/preferences", {
        method: "PATCH",
        body: JSON.stringify({ [key]: !preferences[key] }),
      });
      setPreferences(updated);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Preference could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  const rows = [
    { key: "inAppEnabled" as const, label: "In-app notifications", detail: "Show alerts in this notification center", icon: <Bell size={15} /> },
    { key: "emailEnabled" as const, label: "Email notifications", detail: preferences?.emailProviderConfigured ? "Send incident alerts to your verified account email" : "SMTP provider is not configured; no email will be sent", icon: <Mail size={15} /> },
    { key: "incidentAlerts" as const, label: "Incident alerts", detail: "When an outage or incident update is posted" },
    { key: "recoveryAlerts" as const, label: "Recovery alerts", detail: "When a service returns to normal" },
  ];
  return <section className={compact ? "" : "card p-4"}>
    <div className="mb-4 flex items-center gap-2"><Settings2 size={16} className="text-[var(--accent)]" /><h2 className="text-[13px] font-semibold">Notification preferences</h2></div>
    <p className="mb-3 text-[10px] leading-4 text-[var(--muted)]">Email is queued asynchronously. “Accepted” means the configured mail server accepted the message; it does not confirm inbox delivery.</p>
    {error && <p role="alert" className="mb-3 text-[11px] text-red-500">{error}</p>}
    {!preferences ? <div className="space-y-3">{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-12" />)}</div> : rows.map((row) => <div key={row.key} className="flex items-center justify-between gap-3 border-b border-[var(--line)] py-3 last:border-0"><div className="flex items-start gap-2.5">{row.icon && <span className="mt-0.5 text-[var(--muted)]">{row.icon}</span>}<div><p className="text-[11px] font-semibold">{row.label}</p><p className="mt-1 text-[10px] text-[var(--muted)]">{row.detail}</p></div></div><button role="switch" aria-checked={preferences[row.key]} aria-label={row.label} disabled={saving} onClick={() => void toggle(row.key)} className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-50 ${preferences[row.key] ? "bg-[var(--accent)]" : "bg-slate-400/40"}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${preferences[row.key] ? "translate-x-[18px]" : "translate-x-0.5"}`} /></button></div>)}
  </section>;
}
