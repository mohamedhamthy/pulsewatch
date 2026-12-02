import type { MonitorState } from "./monitor-state";

export function isNewOutage(previous: MonitorState, next: MonitorState) {
  return previous !== "Down" && next === "Down";
}

export function isMonitorRecovered(success: boolean, next: MonitorState) {
  return success && next === "Operational";
}
