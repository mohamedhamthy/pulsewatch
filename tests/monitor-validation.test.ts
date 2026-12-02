import assert from "node:assert/strict";
import test from "node:test";
import { monitorInputSchema } from "../lib/validation/monitor";

const validMonitor = {
  name: "Public API",
  url: "https://example.com/health",
  method: "GET",
  type: "HTTPS",
  intervalSeconds: 60,
  timeoutMs: 10000,
  expectedStatusCodes: [200, 204],
  headers: { Accept: "application/json" },
};

test("accepts supported monitoring intervals and expected HTTP status codes", () => {
  const parsed = monitorInputSchema.safeParse(validMonitor);
  assert.equal(parsed.success, true);
  if (parsed.success) assert.deepEqual(parsed.data.expectedStatusCodes, [200, 204]);
});

test("rejects intervals below one minute and malformed custom headers", () => {
  assert.equal(monitorInputSchema.safeParse({ ...validMonitor, intervalSeconds: 30 }).success, false);
  assert.equal(monitorInputSchema.safeParse({ ...validMonitor, headers: { Host: "internal" } }).success, false);
  assert.equal(monitorInputSchema.safeParse({ ...validMonitor, expectedStatusCodes: [99] }).success, false);
});
