import { AnalyticsScreen } from "@/components/analytics-screen";
import { IncidentsScreen } from "@/components/incident-screens";
import { DatabaseMonitorsScreen } from "@/components/database-monitor-screens";
import { NotificationsScreen } from "@/components/notifications-screen";
import { SettingsScreen } from "@/components/settings-screen";
import { StatusPagesScreen } from "@/components/status-page-screens";

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  switch (section) {
    case "monitors": return <DatabaseMonitorsScreen />;
    case "incidents": return <IncidentsScreen />;
    case "analytics": return <AnalyticsScreen />;
    case "notifications": return <NotificationsScreen />;
    case "status-pages": return <StatusPagesScreen />;
    case "settings": return <SettingsScreen />;
    case "integrations": return <SimplePage title="Integrations" description="Connect the tools your team uses. Integration configuration will be available in a later phase." />;
    case "api-keys": return <SimplePage title="API keys" description="Create and manage API access in a future backend-connected phase." />;
    case "team": return <SettingsScreen section="team" />;
    case "profile": return <SettingsScreen section="profile" />;
    default: return <SimplePage title="Workspace" description="This workspace section is not available in the demo." />;
  }
}

function SimplePage({ title, description }: { title: string; description: string }) {
  return <main className="card mx-auto mt-8 max-w-2xl p-8 text-center"><h1 className="text-xl font-semibold">{title}</h1><p className="mt-2 text-sm text-[var(--muted)]">{description}</p></main>;
}
