export type MonitorState = "Unknown" | "Operational" | "Degraded" | "Down" | "Paused";

export function transitionMonitorState(
  status: MonitorState,
  consecutiveFailures: number,
  failureThreshold: number,
  success: boolean,
) {
  if (status === "Paused") {
    return { status, consecutiveFailures };
  }
  if (success) {
    return { status: "Operational" as const, consecutiveFailures: 0 };
  }
  const failures = consecutiveFailures + 1;
  return {
    status: failures >= failureThreshold ? "Down" as const : status,
    consecutiveFailures: failures,
  };
}
