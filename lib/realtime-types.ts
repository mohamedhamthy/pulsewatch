export const realtimeEventNames = [
  "monitor:status",
  "monitor:check-completed",
  "incident:created",
  "incident:updated",
  "incident:resolved",
  "notification:created",
] as const;

export type RealtimeEventName = (typeof realtimeEventNames)[number];
