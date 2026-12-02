"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell, Check, Clock3, LockKeyhole, Moon, Plus, Sun, UserRound, Users } from "lucide-react";
import { Button, DemoNotice, PageHeader, StatusBadge } from "@/components/demo-ui";
import { useDemoStore } from "@/lib/demo-store";
import { NotificationPreferencesPanel } from "@/components/notifications-screen";

const sections = [
  { id: "profile", name: "Profile", icon: UserRound },
  { id: "general", name: "General", icon: Sun },
  { id: "notifications", name: "Notifications", icon: Bell },
  { id: "security", name: "Security", icon: LockKeyhole },
  { id: "team", name: "Team", icon: Users },
];

export function SettingsScreen({ section = "general" }: { section?: string }) {
  const active = sections.some((item) => item.id === section) ? section : "general";
  const isLiveNotifications = active === "notifications";
  return <div>
    <PageHeader eyebrow="Workspace" title="Settings" description={isLiveNotifications ? "Choose where incident alerts and recoveries are delivered." : "Manage workspace preferences and your demo profile."} />
    {!isLiveNotifications && <DemoNotice />}
    <div className="grid gap-4 lg:grid-cols-[210px_1fr]">
      <nav className="card h-fit p-2" aria-label="Settings sections">{sections.map((item) => { const Icon = item.icon; return <Link key={item.id} href={`/dashboard/settings/${item.id}`} aria-current={active === item.id ? "page" : undefined} className={`mb-1 flex h-9 items-center gap-2.5 rounded-lg px-3 text-[12px] font-medium last:mb-0 ${active === item.id ? "bg-[var(--accent-soft)] text-[var(--foreground)]" : "text-[var(--muted)] hover:bg-[var(--background)]"}`}><Icon size={15} />{item.name}</Link>; })}</nav>
      <section className="card min-w-0 p-4 md:p-6">
        {active === "profile" && <ProfileSettings />}
        {active === "general" && <GeneralSettings />}
        {active === "notifications" && <NotificationSettings />}
        {active === "security" && <SecuritySettings />}
        {active === "team" && <TeamSettings />}
      </section>
    </div>
  </div>;
}

function ProfileSettings() {
  const { preferences, savePreferences, notify } = useDemoStore();
  const [name, setName] = useState(preferences.name);
  const [email, setEmail] = useState(preferences.email);
  const [error, setError] = useState("");
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError("Enter your name and a valid email address."); return; }
    savePreferences({ ...preferences, name: name.trim(), email: email.trim() });
    setError("");
    notify("Profile updated in this browser's demo data.");
  }
  return <form onSubmit={submit}><SectionTitle title="Profile" description="Personal information for your demo workspace." /><div className="mb-5 flex items-center gap-3"><span className="grid h-14 w-14 place-items-center rounded-full bg-[var(--accent-soft)] text-lg font-semibold text-[var(--accent)]">{name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase() || "PW"}</span><div><p className="text-[12px] font-semibold">Profile avatar</p><p className="mt-1 text-[10px] text-[var(--muted)]">Initials placeholder · image upload is not connected</p></div></div><div className="grid gap-4 sm:grid-cols-2"><FormField label="Full name"><input required value={name} onChange={(event) => setName(event.target.value)} className="field" /></FormField><FormField label="Email address"><input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="field" /></FormField></div>{error && <p role="alert" className="mt-3 text-[11px] text-red-500">{error}</p>}<SaveButton /></form>;
}

function GeneralSettings() {
  const { preferences, savePreferences, notify } = useDemoStore();
  const [theme, setTheme] = useState("dark");
  useEffect(() => {
    const timer = window.setTimeout(() => setTheme(localStorage.getItem("pulsewatch-theme") ?? "dark"), 0);
    return () => window.clearTimeout(timer);
  }, []);
  function setAppearance(value: string) {
    setTheme(value);
    document.documentElement.classList.toggle("dark", value === "dark");
    localStorage.setItem("pulsewatch-theme", value);
    notify(`Appearance changed to ${value} mode.`);
  }
  return <div><SectionTitle title="General" description="Appearance and regional preferences." /><div className="border-b border-[var(--line)] py-4"><p className="text-[12px] font-semibold">Appearance</p><p className="mt-1 text-[10px] text-[var(--muted)]">Choose your preferred dashboard theme.</p><div className="mt-3 flex gap-2"><Button onClick={() => setAppearance("light")} aria-pressed={theme === "light"} className={theme === "light" ? "border-[var(--accent)] text-[var(--accent)]" : ""}><Sun size={14} />Light</Button><Button onClick={() => setAppearance("dark")} aria-pressed={theme === "dark"} className={theme === "dark" ? "border-[var(--accent)] text-[var(--accent)]" : ""}><Moon size={14} />Dark</Button></div></div><label className="block max-w-sm py-4 text-[12px] font-semibold">Time zone<select value={preferences.timezone} onChange={(event) => { savePreferences({ ...preferences, timezone: event.target.value }); notify("Time zone updated in local demo settings."); }} className="field mt-2"><option value="Asia/Colombo">Asia/Colombo (UTC+05:30)</option><option value="UTC">UTC</option><option value="America/New_York">America/New_York</option><option value="Europe/London">Europe/London</option><option value="Asia/Tokyo">Asia/Tokyo</option></select></label><p className="flex items-center gap-2 text-[10px] text-[var(--muted)]"><Clock3 size={13} />Time zone affects the way timestamps are displayed in this demo.</p></div>;
}

function NotificationSettings() {
  return <NotificationPreferencesPanel compact />;
}

function SecuritySettings() {
  const { notify } = useDemoStore();
  const [submitted, setSubmitted] = useState(false);
  return <div><SectionTitle title="Security" description="Security controls preview. Authentication is not connected in this demo." /><form onSubmit={(event) => { event.preventDefault(); setSubmitted(true); notify("Password changes are unavailable until authentication is implemented."); }} className="max-w-md"><h3 className="text-[12px] font-semibold">Change password</h3><FormField label="Current password"><input type="password" autoComplete="current-password" className="field" /></FormField><FormField label="New password"><input type="password" autoComplete="new-password" className="field" /></FormField><FormField label="Confirm new password"><input type="password" autoComplete="new-password" className="field" /></FormField>{submitted && <p className="mt-3 text-[11px] text-amber-600">Password was not changed. Connect an authentication provider to enable this feature.</p>}<Button type="submit" className="mt-4"><LockKeyhole size={13} />Update password</Button></form><div className="mt-7 border-t border-[var(--line)] pt-5"><h3 className="text-[12px] font-semibold">Sessions</h3><p className="mt-1 text-[10px] text-[var(--muted)]">Session management will be available when authentication is implemented.</p></div></div>;
}

type TeamMember = { name: string; email: string; role: "Owner" | "Admin" | "Member" | "Viewer"; status: "Active" | "Pending" };
const initialMembers: TeamMember[] = [
  { name: "Mohamed Hamthy", email: "mohamed@pulsewatch.io", role: "Owner", status: "Active" },
  { name: "Ayesha Khan", email: "ayesha@pulsewatch.io", role: "Admin", status: "Active" },
  { name: "Sam Lee", email: "sam@pulsewatch.io", role: "Member", status: "Active" },
  { name: "Taylor Morgan", email: "taylor@pulsewatch.io", role: "Viewer", status: "Pending" },
];

function TeamSettings() {
  const [members, setMembers] = useState(initialMembers);
  const [invite, setInvite] = useState("");
  const [error, setError] = useState("");
  const { notify } = useDemoStore();
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invite)) { setError("Enter a valid email address."); return; }
    if (members.some((member) => member.email.toLowerCase() === invite.toLowerCase())) { setError("This email is already in the demo team."); return; }
    setMembers([...members, { name: invite.split("@")[0], email: invite, role: "Member", status: "Pending" }]);
    setInvite(""); setError(""); notify("Demo team member added locally.");
  }
  return <div><SectionTitle title="Team" description="Team members and roles in the sample workspace." /><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><p className="text-[11px] text-[var(--muted)]">{members.length} members</p><form onSubmit={submit} className="flex w-full min-w-0 gap-2 sm:w-auto"><input type="email" value={invite} onChange={(event) => setInvite(event.target.value)} placeholder="teammate@company.com" className="field min-w-0 flex-1 sm:min-w-[190px]" /><Button type="submit" variant="primary" className="shrink-0"><Plus size={13} />Invite</Button></form></div>{error && <p role="alert" className="mb-3 text-[11px] text-red-500">{error}</p>}<div className="overflow-x-auto"><table className="w-full min-w-[450px] text-left"><thead><tr className="h-9 text-[10px] uppercase text-[var(--muted)]"><th>Name</th><th>Role</th><th>Status</th></tr></thead><tbody>{members.map((member) => <tr key={member.email} className="h-12 border-t border-[var(--line)]"><td><p className="text-[11px] font-semibold">{member.name}</p><p className="text-[10px] text-[var(--muted)]">{member.email}</p></td><td><StatusBadge value={member.role} /></td><td><StatusBadge value={member.status} /></td></tr>)}</tbody></table></div><p className="mt-4 text-[10px] text-[var(--muted)]">Invitations are local demo interactions; no email is sent and roles do not enforce permissions.</p></div>;
}

function SectionTitle({ title, description }: { title: string; description: string }) {
  return <div className="mb-4 border-b border-[var(--line)] pb-4"><h2 className="text-[14px] font-semibold">{title}</h2><p className="mt-1 text-[10px] text-[var(--muted)]">{description}</p></div>;
}

function FormField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="mt-4 block text-[11px] font-medium">{label}{children}</label>;
}

function SaveButton() {
  return <div className="mt-5 border-t border-[var(--line)] pt-4"><Button type="submit" variant="primary"><Check size={14} />Save profile</Button></div>;
}
