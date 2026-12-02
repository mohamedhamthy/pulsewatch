import { IncidentDetailScreen } from "@/components/incident-screens";
import { DatabaseMonitorCreateScreen, DatabaseMonitorDetailScreen } from "@/components/database-monitor-screens";
import { SettingsScreen } from "@/components/settings-screen";
import { EmptyState } from "@/components/demo-ui";

export default async function DetailPage({ params }: { params: Promise<{ section: string; id: string }> }) {
  const { section, id } = await params;
  if (section === "monitors") return id === "new" ? <DatabaseMonitorCreateScreen /> : <DatabaseMonitorDetailScreen id={id} />;
  if (section === "incidents") return <IncidentDetailScreen id={id} />;
  if (section === "settings") return <SettingsScreen section={id} />;
  return <EmptyState title="Page not found" description="This dashboard detail page is not part of the demo." />;
}
