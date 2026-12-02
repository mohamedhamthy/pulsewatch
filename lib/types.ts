export type MonitorStatus = "Operational" | "Degraded" | "Down" | "Paused";
export type IncidentStatus = "Investigating" | "Identified" | "Monitoring" | "Resolved";
export type IncidentSeverity = "Minor" | "Major" | "Critical";

export type Monitor = {
  id: string;
  name: string;
  url: string;
  method: "GET" | "HEAD" | "POST" | "PUT";
  type: "HTTP" | "HTTPS" | "API";
  status: MonitorStatus;
  uptime: number;
  responseTime: number;
  interval: number;
  lastChecked: string;
  createdAt: string;
};

export type IncidentUpdate = {
  id: string;
  status: IncidentStatus;
  message: string;
  createdAt: string;
};

export type Incident = {
  id: string;
  title: string;
  status: IncidentStatus;
  severity: IncidentSeverity;
  monitorId: string;
  startedAt: string;
  updatedAt: string;
  durationMinutes: number;
  timeline: IncidentUpdate[];
};

export type NotificationItem = {
  id: string;
  title: string;
  description: string;
  category: "Incident" | "Recovery" | "Report" | "Monitor";
  createdAt: string;
  read: boolean;
  incidentId?: string;
};

export type StatusPage = {
  id: string;
  name: string;
  slug: string;
  description: string;
  visibility: "Public" | "Private";
  monitorIds: string[];
  createdAt: string;
};

export type DemoPreferences = {
  name: string;
  email: string;
  timezone: string;
  emailNotifications: boolean;
  inAppNotifications: boolean;
  incidentAlerts: boolean;
  recoveryAlerts: boolean;
};
