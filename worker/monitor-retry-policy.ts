import type { CheckResult } from "../lib/monitor-checker";

export const maximumCheckAttempts = 3;
const retryableErrors = new Set([
  "TIMEOUT",
  "DNS_FAILED",
  "DNS_TIMEOUT",
  "CONNECTION_FAILED",
  "NETWORK_ERROR",
  "TLS_ERROR",
  "UNEXPECTED_STATUS",
]);

export function shouldRetryMonitorCheck(result: CheckResult, attemptsMade: number, maxAttempts = maximumCheckAttempts) {
  return !result.success && Boolean(result.errorCode && retryableErrors.has(result.errorCode)) && attemptsMade + 1 < maxAttempts;
}
