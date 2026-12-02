import { z } from "zod";

const requestHeadersSchema = z.record(z.string(), z.string().max(8192))
  .refine((headers) => Object.keys(headers).length <= 20, "No more than 20 request headers are allowed.")
  .refine((headers) => Object.entries(headers).every(([name, value]) =>
    /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) &&
    !/^(host|connection|content-length|transfer-encoding|proxy-authorization|proxy-connection)$/i.test(name) &&
    !/[\r\n]/.test(value)
  ), "A request header name or value is invalid.");

const monitorObjectSchema = z.object({
  name: z.string().trim().min(1).max(120),
  url: z.string().trim().url().max(2048),
  method: z.enum(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]).default("GET"),
  type: z.enum(["HTTP", "HTTPS", "API"]).default("HTTPS"),
  intervalSeconds: z.number().int().min(60).max(3600).default(60),
  timeoutMs: z.number().int().min(1000).max(60000).default(10000),
  failureThreshold: z.number().int().min(1).max(5).default(2),
  expectedStatusCodes: z.array(z.number().int().min(100).max(599)).min(1).max(20).default([200]),
  headers: requestHeadersSchema.default({}),
});

function validateMonitorUrl(
  monitor: { url?: string; type?: "HTTP" | "HTTPS" | "API" },
  context: z.RefinementCtx,
) {
  if (!monitor.url) return;
  const url = new URL(monitor.url);
  if (!["http:", "https:"].includes(url.protocol)) {
    context.addIssue({ code: "custom", path: ["url"], message: "Only HTTP and HTTPS URLs are supported." });
  }
  if (monitor.type === "HTTP" && url.protocol !== "http:") {
    context.addIssue({ code: "custom", path: ["type"], message: "HTTP monitors require an http:// URL." });
  }
  if (monitor.type === "HTTPS" && url.protocol !== "https:") {
    context.addIssue({ code: "custom", path: ["type"], message: "HTTPS monitors require an https:// URL." });
  }
}

export const monitorInputSchema = monitorObjectSchema.superRefine(validateMonitorUrl);

export const monitorPatchSchema = monitorObjectSchema.partial()
  .superRefine(validateMonitorUrl)
  .refine((value) => Object.keys(value).length > 0, "At least one monitor field must be provided.");

export const monitorListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  status: z.enum(["Unknown", "Operational", "Degraded", "Down", "Paused"]).optional(),
  type: z.enum(["HTTP", "HTTPS", "API"]).optional(),
  sortBy: z.enum(["name", "status", "createdAt", "lastCheckedAt"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});
