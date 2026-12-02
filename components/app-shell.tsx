"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, BarChart3, Bell, Boxes, ChevronDown, Command, KeyRound, LayoutDashboard, Menu, Moon, PanelLeftClose, PanelLeftOpen, Search, Settings, Sun, Users, X, Zap } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { DropdownMenu, MenuItemLink, Tooltip } from "@/components/demo-ui";
import { useDemoStore } from "@/lib/demo-store";
import { logoutAction } from "@/lib/auth-actions";
import { RealtimeBridge } from "@/components/realtime-bridge";

const primary = [
  { name: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { name: "Monitors", href: "/dashboard/monitors", icon: Activity },
  { name: "Incidents", href: "/dashboard/incidents", icon: Zap },
  { name: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
  { name: "Status Pages", href: "/dashboard/status-pages", icon: Boxes },
];
const secondary = [
  { name: "Notifications", href: "/dashboard/notifications", icon: Bell },
  { name: "Integrations", href: "/dashboard/integrations", icon: Boxes },
  { name: "API Keys", href: "/dashboard/api-keys", icon: KeyRound },
  { name: "Team", href: "/dashboard/settings/team", icon: Users },
];
const routeNames: Record<string, string> = {
  dashboard: "Overview", monitors: "Monitors", incidents: "Incidents", analytics: "Analytics",
  "status-pages": "Status Pages", notifications: "Notifications", integrations: "Integrations",
  "api-keys": "API Keys", team: "Team", settings: "Settings", profile: "Profile", general: "General",
  security: "Security", new: "Add Monitor",
};

type ShellNotification = {
  id: string;
  title: string;
  message: string;
  type: string;
  incidentId: string | null;
  createdAt: string;
  readAt: string | null;
};

const themeChangeEvent = "pulsewatch:theme-change";
function subscribeToTheme(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(themeChangeEvent, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(themeChangeEvent, callback);
  };
}
function getThemeSnapshot() {
  return localStorage.getItem("pulsewatch-theme") ?? "dark";
}
function getServerThemeSnapshot() {
  return "dark";
}

export function AppShell({ children, currentUser }: { children: React.ReactNode; currentUser: { name: string; email: string } }) {
  const pathname = usePathname();
  const { preferences, incidents, monitors } = useDemoStore();
  const [notifications, setNotifications] = useState<ShellNotification[]>([]);
  const [activeIncidents, setActiveIncidents] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const dark = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, getServerThemeSnapshot) === "dark";
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const profileName = currentUser.name || preferences.name;
  const profileEmail = currentUser.email || preferences.email;
  const profileInitials = profileName.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase() || "PW";
  const unreadCount = notifications.filter((item) => !item.readAt).length;
  const searchResults = [
    { name: "Overview", href: "/dashboard" },
    ...monitors.map((monitor) => ({ name: monitor.name, href: `/dashboard/monitors/${monitor.id}` })),
    ...incidents.map((incident) => ({ name: incident.title, href: `/dashboard/incidents/${incident.id}` })),
    { name: "Analytics", href: "/dashboard/analytics" },
    { name: "Status Pages", href: "/dashboard/status-pages" },
    { name: "Settings", href: "/dashboard/settings" },
  ].filter((item) => item.name.toLowerCase().includes(searchQuery.toLowerCase()));
  const segments = pathname.split("/").filter(Boolean);
  const breadcrumbs = segments.map((segment, index) => {
    const href = `/${segments.slice(0, index + 1).join("/")}`;
    const monitor = index === 2 && segments[1] === "monitors" ? monitors.find((item) => item.id === segment) : undefined;
    const incident = index === 2 && segments[1] === "incidents" ? incidents.find((item) => item.id === segment) : undefined;
    return { href, label: monitor?.name ?? incident?.title ?? routeNames[segment] ?? segment.replace(/-/g, " ") };
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  useEffect(() => {
    let active = true;
    async function refreshLiveCounts() {
      try {
        const [notificationResponse, incidentResponse] = await Promise.all([
          fetch("/api/v1/notifications?limit=5", { cache: "no-store" }),
          fetch("/api/v1/incidents?page=1&pageSize=1", { cache: "no-store" }),
        ]);
        if (!notificationResponse.ok || !incidentResponse.ok) throw new Error("Live navigation data could not be loaded.");
        const [notificationBody, incidentBody] = await Promise.all([notificationResponse.json(), incidentResponse.json()]);
        if (!active) return;
        setNotifications(notificationBody.data.notifications);
        setActiveIncidents(incidentBody.meta.activeCount ?? 0);
      } catch (error) {
        console.error("Could not refresh dashboard notification counts.", error);
      }
    }
    void refreshLiveCounts();
    const handleRealtime = () => { void refreshLiveCounts(); };
    window.addEventListener("pulsewatch:realtime", handleRealtime);
    return () => {
      active = false;
      window.removeEventListener("pulsewatch:realtime", handleRealtime);
    };
  }, []);

  async function markNotificationRead(id: string) {
    try {
      const response = await fetch(`/api/v1/notifications/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ read: true }),
      });
      if (!response.ok) throw new Error("Notification could not be marked as read.");
      setNotifications((current) => current.map((item) => item.id === id ? { ...item, readAt: new Date().toISOString() } : item));
    } catch (error) {
      console.error("Could not mark notification as read.", error);
    }
  }

  useEffect(() => {
    function handleKeyboard(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchQuery("");
        setSearchOpen(true);
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        setMobileOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyboard);
    return () => window.removeEventListener("keydown", handleKeyboard);
  }, []);

  function toggleTheme() {
    const next = !dark;
    localStorage.setItem("pulsewatch-theme", next ? "dark" : "light");
    window.dispatchEvent(new Event(themeChangeEvent));
  }

  function navLink(item: (typeof primary)[number] | (typeof secondary)[number]) {
    const active = item.href === "/dashboard" ? pathname === "/dashboard" : pathname === item.href || pathname.startsWith(`${item.href}/`);
    const Icon = item.icon;
    const content = (
      <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)} aria-current={active ? "page" : undefined}
        title={sidebarCollapsed && !mobileOpen ? item.name : undefined}
        className={`group mb-1 flex h-10 items-center gap-3 rounded-[10px] px-3 text-[13px] font-medium transition-colors focus-ring ${
          active ? "bg-[var(--accent-soft)] text-[var(--foreground)]" : "text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
        } ${sidebarCollapsed && !mobileOpen ? "justify-center px-0" : ""}`}>
        <Icon size={17} strokeWidth={active ? 2.2 : 1.8} />
        {(!sidebarCollapsed || mobileOpen) && <span className="min-w-0 flex-1 truncate">{item.name}</span>}
        {item.name === "Incidents" && activeIncidents > 0 && (!sidebarCollapsed || mobileOpen) && <span className="grid h-5 min-w-5 place-items-center rounded-md bg-[var(--danger-soft)] px-1 text-[10px] font-semibold text-[var(--danger)]">{activeIncidents}</span>}
      </Link>
    );
    return sidebarCollapsed && !mobileOpen ? <Tooltip key={item.href} label={item.name}>{content}</Tooltip> : content;
  }

  function sidebarContent(collapsed: boolean) {
    return <>
      <div className={`flex h-[68px] items-center border-b border-[var(--line)] ${collapsed ? "justify-center px-2" : "justify-between px-4"}`}>
        <Link href="/" onClick={() => setMobileOpen(false)} aria-label="PulseWatch home" className={`flex min-w-0 items-center gap-3 focus-ring ${collapsed ? "justify-center" : ""}`}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-[var(--accent)] text-white shadow-[0_6px_18px_color-mix(in_srgb,var(--accent)_24%,transparent)]"><Activity size={18} strokeWidth={2.5} /></span>
          {!collapsed && <span className="min-w-0"><span className="block text-[14px] font-bold tracking-[-.02em]">PulseWatch</span><span className="mt-0.5 block text-[10px] text-[var(--muted)]">Monitoring workspace</span></span>}
        </Link>
        {!collapsed && <button onClick={() => setMobileOpen(false)} className="rounded-lg p-2 text-[var(--muted)] transition-colors hover:bg-[var(--surface-hover)] lg:hidden" aria-label="Close navigation"><X size={17} /></button>}
      </div>
      <nav className={`flex-1 overflow-y-auto pb-3 ${collapsed ? "px-2 pt-3" : "px-3 pt-4"}`} aria-label="Main navigation">
        {!collapsed && <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[.13em] text-[var(--muted)]">Workspace</p>}
        {primary.map(navLink)}
        {!collapsed && <p className="mb-2 mt-6 px-3 text-[10px] font-semibold uppercase tracking-[.13em] text-[var(--muted)]">Manage</p>}
        {secondary.map(navLink)}
      </nav>
      <div className={`border-t border-[var(--line)] p-2 ${collapsed ? "flex flex-col items-center" : "space-y-1"}`}>
        <Link href="/dashboard/settings" onClick={() => setMobileOpen(false)} title={collapsed ? "Settings" : undefined} className={`flex h-10 items-center gap-3 rounded-[10px] px-3 text-[12px] font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)] ${collapsed ? "w-10 justify-center px-0" : ""}`}><Settings size={16} />{!collapsed && "Settings"}</Link>
        {!mobileOpen && <button onClick={() => setSidebarCollapsed((value) => !value)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"} className={`hidden h-9 items-center gap-3 rounded-[10px] px-3 text-[11px] text-[var(--muted)] transition-colors hover:bg-[var(--surface-hover)] lg:flex ${collapsed ? "w-10 justify-center px-0" : "w-full"}`}>{collapsed ? <PanelLeftOpen size={16} /> : <><PanelLeftClose size={16} />Collapse sidebar</>}</button>}
      </div>
    </>;
  }

  return (
    <div className="min-h-screen">
      <RealtimeBridge />
      <aside className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-[var(--line)] bg-[var(--sidebar)] transition-[width] duration-200 lg:flex ${sidebarCollapsed ? "w-[76px]" : "w-[248px]"}`}>
        {sidebarContent(sidebarCollapsed)}
      </aside>
      {mobileOpen && <div className="fixed inset-0 z-50 lg:hidden"><button className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} aria-label="Close menu overlay" /><aside className="absolute inset-y-0 left-0 flex w-[280px] flex-col border-r border-[var(--line)] bg-[var(--sidebar)] shadow-[var(--shadow-popover)]">{sidebarContent(false)}</aside></div>}

      <div className={`transition-[padding] duration-200 ${sidebarCollapsed ? "lg:pl-[76px]" : "lg:pl-[248px]"}`}>
        <header className="sticky top-0 z-30 flex h-[68px] min-w-0 items-center gap-2 border-b border-[var(--line)] bg-[color:var(--background)]/90 px-3 backdrop-blur-xl sm:gap-3 sm:px-4 lg:px-6">
          <button className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-[var(--line)] bg-[var(--surface)] text-[var(--foreground)] transition-colors hover:bg-[var(--surface-hover)] lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={17} /></button>
          <nav aria-label="Breadcrumb" className="hidden min-w-0 shrink items-center gap-1.5 overflow-hidden text-[11px] md:flex">
            {breadcrumbs.map((item, index) => <span key={item.href} className="flex min-w-0 items-center gap-1.5">{index > 0 && <span className="text-[var(--line)]">/</span>}{index === breadcrumbs.length - 1 ? <span aria-current="page" className="truncate font-semibold text-[var(--foreground)]">{item.label}</span> : <Link href={item.href} className="truncate text-[var(--muted)] transition-colors hover:text-[var(--foreground)]">{item.label}</Link>}</span>)}
          </nav>
          <button onClick={() => { setSearchQuery(""); setSearchOpen(true); }} className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[10px] border border-[var(--line)] bg-[var(--surface)] px-2.5 text-left text-[12px] text-[var(--muted)] transition-colors hover:border-[color-mix(in_srgb,var(--accent)_40%,var(--line))] hover:bg-[var(--surface-raised)] focus-ring sm:max-w-[350px] sm:px-3">
            <Search size={15} className="shrink-0" /><span className="min-w-0 flex-1 truncate">Search anything...</span>
            <span className="hidden items-center gap-1 rounded-md border border-[var(--line)] px-1.5 py-0.5 text-[9px] sm:flex"><Command size={10} /> K</span>
          </button>
          <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
            <Tooltip label={dark ? "Switch to light theme" : "Switch to dark theme"}><button onClick={toggleTheme} className="grid h-9 w-9 place-items-center rounded-[10px] text-[var(--muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)] focus-ring" aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}>{dark ? <Moon size={16} /> : <Sun size={16} />}</button></Tooltip>
            <DropdownMenu label="Notifications" triggerClassName="grid h-9 w-9 place-items-center rounded-[10px] text-[var(--muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]" trigger={<span className="relative grid h-9 w-9 place-items-center"><Bell size={16} />{unreadCount > 0 && <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full border-2 border-[var(--background)] bg-[var(--danger)]" />}</span>}>
              <div className="flex items-center justify-between px-3 py-2"><span className="text-[12px] font-semibold">Notifications</span><span className="text-[10px] text-[var(--muted)]">{unreadCount} unread</span></div>
              {notifications.slice(0, 3).map((item) => <MenuItemLink key={item.id} href={item.incidentId ? `/dashboard/incidents/${item.incidentId}` : "/dashboard/notifications"} onClick={() => { if (!item.readAt) void markNotificationRead(item.id); }} className="items-start gap-2">
                <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${item.readAt ? "bg-[var(--line)]" : "bg-[var(--accent)]"}`} /><span className="min-w-0"><span className="block truncate font-semibold">{item.title}</span><span className="mt-0.5 block truncate text-[10px] text-[var(--muted)]">{new Date(item.createdAt).toLocaleString()}</span></span>
              </MenuItemLink>)}
              <div className="my-1 border-t border-[var(--line)]" />
              <MenuItemLink href="/dashboard/notifications" className="justify-center font-semibold text-[var(--accent)]">View notification center</MenuItemLink>
            </DropdownMenu>
            <DropdownMenu label={`Account menu for ${profileName}`} triggerClassName="flex h-9 items-center gap-1.5 rounded-[10px] px-1.5 transition-colors hover:bg-[var(--surface-hover)] focus-ring sm:ml-1 sm:px-2" trigger={<><span title={profileName} className="grid h-7 w-7 place-items-center rounded-full bg-[var(--accent)] text-[10px] font-bold text-white">{profileInitials}</span><ChevronDown size={13} className="hidden text-[var(--muted)] sm:block" /></>}>
              <div className="border-b border-[var(--line)] px-3 py-2"><p className="truncate text-[12px] font-semibold">{profileName}</p><p className="mt-0.5 truncate text-[10px] text-[var(--muted)]">{profileEmail}</p></div>
              <MenuItemLink href="/dashboard/settings/profile">Profile</MenuItemLink>
              <MenuItemLink href="/dashboard/settings/general">Preferences</MenuItemLink>
              <form action={logoutAction}><button type="submit" role="menuitem" className="focus-ring flex min-h-9 w-full items-center rounded-lg px-3 py-2 text-left text-[12px] text-[var(--foreground)] transition-colors hover:bg-[var(--surface-hover)]">Log out</button></form>
            </DropdownMenu>
          </div>
        </header>
        <main className="mx-auto max-w-[1600px] min-w-0 p-4 sm:p-5 md:p-6 lg:p-8">{children}</main>
      </div>

      {searchOpen && <div className="fixed inset-0 z-[60] flex justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget) setSearchOpen(false); }}>
        <div role="dialog" aria-modal="true" aria-label="Search PulseWatch" className="popover-surface h-fit w-full max-w-xl overflow-hidden rounded-xl">
          <div className="flex h-14 items-center gap-3 border-b border-[var(--line)] px-4"><Search size={17} className="shrink-0 text-[var(--muted)]" /><input autoFocus value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search monitors, incidents, and pages..." className="h-full min-w-0 flex-1 bg-transparent text-[13px] outline-none" /><button onClick={() => setSearchOpen(false)} className="rounded-md border border-[var(--line)] px-2 py-1 text-[10px] text-[var(--muted)] focus-ring">ESC</button></div>
          <div className="max-h-[55vh] overflow-y-auto p-2">{searchResults.length ? searchResults.map((item) => <Link key={item.href} href={item.href} onClick={() => setSearchOpen(false)} className="flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-[12px] transition-colors hover:bg-[var(--surface-hover)]"><Activity size={14} className="shrink-0 text-[var(--muted)]" /><span className="truncate">{item.name}</span></Link>) : <p className="px-3 py-7 text-center text-[12px] text-[var(--muted)]">No matching pages.</p>}</div>
        </div>
      </div>}
    </div>
  );
}
