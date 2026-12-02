import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import * as http from "node:http";
import * as https from "node:https";
import type { LookupAddress } from "node:dns";
import { decryptMonitorHeaders } from "./monitor-crypto";
import { isBlockedHostname, isPublicAddress } from "./ssrf-policy";

export class MonitorTargetError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "MonitorTargetError";
  }
}

function normalizedHostname(hostname: string) {
  return hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
}

export async function validateMonitorTarget(input: string, timeoutMs = 5000): Promise<{ url: URL; addresses: LookupAddress[]; hostname: string }> {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new MonitorTargetError("INVALID_URL", "The monitor URL is invalid.");
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new MonitorTargetError("UNSUPPORTED_PROTOCOL", "Only HTTP and HTTPS destinations are allowed.");
  }
  if (url.username || url.password) {
    throw new MonitorTargetError("URL_CREDENTIALS", "Credentials must not be embedded in a monitor URL.");
  }
  const hostname = normalizedHostname(url.hostname);
  if (isBlockedHostname(hostname)) {
    throw new MonitorTargetError("PRIVATE_HOST", "Local and internal hostnames cannot be monitored.");
  }

  const literalFamily = isIP(hostname);
  let addresses: LookupAddress[];
  if (literalFamily) {
    addresses = [{ address: hostname, family: literalFamily }];
  } else {
    try {
      let timer: NodeJS.Timeout | undefined;
      try {
        addresses = await Promise.race([
          lookup(hostname, { all: true, verbatim: true }),
          new Promise<never>((_resolve, reject) => {
            timer = setTimeout(() => reject(new MonitorTargetError("DNS_TIMEOUT", "The monitor hostname lookup timed out.")), timeoutMs);
          }),
        ]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    } catch (error) {
      if (error instanceof MonitorTargetError) throw error;
      throw new MonitorTargetError("DNS_FAILED", "The monitor hostname could not be resolved.");
    }
  }
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new MonitorTargetError("PRIVATE_ADDRESS", "The monitor hostname resolves to a restricted network address.");
  }
  return { url, addresses, hostname };
}

function pinnedLookup(hostname: string, addresses: LookupAddress[]) {
  return (
    requestedHost: string,
    options: { all?: boolean },
    callback: (error: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void,
  ) => {
    if (normalizedHostname(requestedHost) !== hostname) {
      const error = Object.assign(new Error("Resolved host did not match the validated target."), { code: "EHOSTUNREACH" });
      callback(error, "");
      return;
    }
    if (options.all) {
      callback(null, addresses);
      return;
    }
    callback(null, addresses[0].address, addresses[0].family);
  };
}

export type CheckResult = {
  success: boolean;
  statusCode: number | null;
  responseTimeMs: number | null;
  errorCode: string | null;
  errorDetails: string | null;
};

function safeError(code: string, message: string): CheckResult {
  return { success: false, statusCode: null, responseTimeMs: null, errorCode: code, errorDetails: message };
}

export type MonitorCheckConfig = {
  url: string;
  method: string;
  timeoutMs: number;
  expectedStatusCodes: number[];
  headersEncrypted: string | null;
};

export async function performMonitorCheck(monitor: MonitorCheckConfig): Promise<CheckResult> {
  const startedAt = Date.now();
  let destination: Awaited<ReturnType<typeof validateMonitorTarget>>;
  try {
    destination = await validateMonitorTarget(monitor.url, monitor.timeoutMs);
  } catch (error) {
    if (error instanceof MonitorTargetError) return safeError(error.code, error.message);
    throw error;
  }

  const requestHeaders = decryptMonitorHeaders(monitor.headersEncrypted);
  const remainingTimeout = monitor.timeoutMs - (Date.now() - startedAt);
  if (remainingTimeout <= 0) return safeError("TIMEOUT", `The request exceeded the ${monitor.timeoutMs} ms timeout.`);
  const lookup = pinnedLookup(destination.hostname, destination.addresses);
  const commonOptions = {
    method: monitor.method,
    headers: requestHeaders,
    lookup,
    agent: false as const,
  };

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: CheckResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const handleResponse = (response: http.IncomingMessage) => {
      const statusCode = response.statusCode ?? null;
      const responseTimeMs = Date.now() - startedAt;
      response.destroy();
      if (statusCode === null) {
        finish(safeError("INVALID_RESPONSE", "The remote server returned no HTTP status code."));
      } else if (statusCode >= 300 && statusCode < 400) {
        finish({ ...safeError("REDIRECT_REJECTED", "Redirects are not followed by this monitor."), statusCode, responseTimeMs });
      } else {
        const success = monitor.expectedStatusCodes.includes(statusCode);
        finish({
          success,
          statusCode,
          responseTimeMs,
          errorCode: success ? null : "UNEXPECTED_STATUS",
          errorDetails: success ? null : `Received HTTP ${statusCode}; expected ${monitor.expectedStatusCodes.join(", ")}.`,
        });
      }
    };
    const request = destination.url.protocol === "https:"
      ? https.request(destination.url, commonOptions, handleResponse)
      : http.request(destination.url, commonOptions, handleResponse);
    const timer = setTimeout(() => {
      request.destroy();
      finish(safeError("TIMEOUT", `The request exceeded the ${monitor.timeoutMs} ms timeout.`));
    }, remainingTimeout);
    request.on("error", (error: NodeJS.ErrnoException) => {
      const code = error.code === "CERT_HAS_EXPIRED" || error.code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE"
        ? "TLS_ERROR"
        : error.code === "ENOTFOUND" || error.code === "EAI_AGAIN"
          ? "DNS_FAILED"
          : error.code === "ECONNREFUSED" || error.code === "EHOSTUNREACH" || error.code === "ENETUNREACH"
            ? "CONNECTION_FAILED"
            : "NETWORK_ERROR";
      finish(safeError(code, "The monitor request could not be completed."));
    });
    request.end();
  });
}
