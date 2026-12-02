"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Toast } from "@/components/demo-ui";
import { demoIncidents, demoMonitors, demoNotifications, demoStatusPages } from "@/lib/demo-data";
import type { DemoPreferences, Incident, Monitor, NotificationItem, StatusPage } from "@/lib/types";

const STORAGE_KEY = "pulsewatch-phase2-demo";
const defaultPreferences: DemoPreferences = {
  name: "Mohamed Hamthy", email: "mohamed@pulsewatch.io", timezone: "Asia/Colombo",
  emailNotifications: true, inAppNotifications: true, incidentAlerts: true, recoveryAlerts: true,
};

type DemoStore = {
  monitors: Monitor[];
  incidents: Incident[];
  notifications: NotificationItem[];
  statusPages: StatusPage[];
  preferences: DemoPreferences;
  ready: boolean;
  storageError: string | null;
  saveMonitor: (monitor: Monitor) => void;
  deleteMonitor: (id: string) => void;
  updateIncident: (id: string, status: Incident["status"], message: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  saveStatusPage: (page: StatusPage) => void;
  deleteStatusPage: (id: string) => void;
  savePreferences: (preferences: DemoPreferences) => void;
  notify: (message: string) => void;
};

const StoreContext = createContext<DemoStore | null>(null);

export function DemoStoreProvider({ children }: { children: React.ReactNode }) {
  const [monitors, setMonitors] = useState(demoMonitors);
  const [incidents, setIncidents] = useState(demoIncidents);
  const [notifications, setNotifications] = useState(demoNotifications);
  const [statusPages, setStatusPages] = useState(demoStatusPages);
  const [preferences, setPreferences] = useState(defaultPreferences);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<Pick<DemoStore, "monitors" | "incidents" | "notifications" | "statusPages" | "preferences">>;
          if (parsed.monitors) setMonitors(parsed.monitors);
          if (parsed.incidents) setIncidents(parsed.incidents);
          if (parsed.notifications) setNotifications(parsed.notifications);
          if (parsed.statusPages) setStatusPages(parsed.statusPages);
          if (parsed.preferences) setPreferences(parsed.preferences);
        }
      } catch (error) {
        console.error("Unable to load saved PulseWatch demo state.", error);
        setStorageError("Saved demo changes could not be loaded. The session is using sample defaults.");
      } finally {
        setReady(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ monitors, incidents, notifications, statusPages, preferences }));
    } catch (error) {
      console.error("Unable to persist PulseWatch demo state.", error);
      window.setTimeout(() => setStorageError("Demo changes are only available until this page is refreshed."), 0);
    }
  }, [ready, monitors, incidents, notifications, statusPages, preferences]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const saveMonitor = useCallback((monitor: Monitor) => {
    setMonitors((current) => current.some((item) => item.id === monitor.id)
      ? current.map((item) => item.id === monitor.id ? monitor : item)
      : [monitor, ...current]);
  }, []);
  const deleteMonitor = useCallback((id: string) => {
    setMonitors((current) => current.filter((monitor) => monitor.id !== id));
    setStatusPages((current) => current.map((page) => ({ ...page, monitorIds: page.monitorIds.filter((monitorId) => monitorId !== id) })));
  }, []);
  const updateIncident = useCallback((id: string, status: Incident["status"], message: string) => {
    const now = new Date().toISOString();
    setIncidents((current) => current.map((incident) => incident.id === id ? {
      ...incident, status, updatedAt: "Just now",
      durationMinutes: status === "Resolved" ? Math.max(incident.durationMinutes, Math.floor((Date.now() - new Date(incident.startedAt).getTime()) / 60000)) : incident.durationMinutes,
      timeline: [...incident.timeline, { id: `update-${Date.now()}`, status, message, createdAt: now }],
    } : incident));
  }, []);
  const markNotificationRead = useCallback((id: string) => setNotifications((current) => current.map((item) => item.id === id ? { ...item, read: true } : item)), []);
  const markAllNotificationsRead = useCallback(() => setNotifications((current) => current.map((item) => ({ ...item, read: true }))), []);
  const saveStatusPage = useCallback((page: StatusPage) => setStatusPages((current) => current.some((item) => item.id === page.id)
    ? current.map((item) => item.id === page.id ? page : item)
    : [page, ...current]), []);
  const deleteStatusPage = useCallback((id: string) => setStatusPages((current) => current.filter((page) => page.id !== id)), []);
  const savePreferences = useCallback((value: DemoPreferences) => setPreferences(value), []);
  const notify = useCallback((message: string) => setToast(message), []);

  const value = useMemo<DemoStore>(() => ({
    monitors, incidents, notifications, statusPages, preferences, ready, storageError,
    saveMonitor, deleteMonitor, updateIncident, markNotificationRead, markAllNotificationsRead,
    saveStatusPage, deleteStatusPage, savePreferences, notify,
  }), [monitors, incidents, notifications, statusPages, preferences, ready, storageError, saveMonitor, deleteMonitor, updateIncident, markNotificationRead, markAllNotificationsRead, saveStatusPage, deleteStatusPage, savePreferences, notify]);

  return (
    <StoreContext.Provider value={value}>
      {children}
      {storageError && <div role="status" className="fixed bottom-4 left-4 z-[80] max-w-sm rounded-lg border border-amber-500/30 bg-[var(--card)] px-4 py-3 text-xs shadow-lg">{storageError}</div>}
      <Toast message={toast} />
    </StoreContext.Provider>
  );
}

export function useDemoStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useDemoStore must be used inside DemoStoreProvider");
  return context;
}
