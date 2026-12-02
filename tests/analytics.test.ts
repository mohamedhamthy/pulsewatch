import assert from "node:assert/strict";
import test from "node:test";
import { checkUptimePercent, downtimeMilliseconds, mergeDowntimeIntervals } from "../lib/analytics";

test("uptime is null without check records and uses only recorded checks", () => {
  assert.equal(checkUptimePercent(0, 0), null);
  assert.equal(checkUptimePercent(4, 3), 75);
});

test("downtime is clipped to the selected period and overlapping incidents do not double count", () => {
  const start = new Date("2025-01-01T00:00:00.000Z");
  const end = new Date("2025-01-01T01:00:00.000Z");
  const intervals = [
    { monitorId: "m1", start: new Date("2024-12-31T23:50:00.000Z"), end: new Date("2025-01-01T00:30:00.000Z") },
    { monitorId: "m1", start: new Date("2025-01-01T00:20:00.000Z"), end: new Date("2025-01-01T00:40:00.000Z") },
    { monitorId: "m2", start: new Date("2025-01-01T00:10:00.000Z"), end: new Date("2025-01-01T00:20:00.000Z") },
  ];
  assert.equal(mergeDowntimeIntervals(intervals).length, 2);
  assert.equal(downtimeMilliseconds(intervals, start, end), 50 * 60 * 1000);
});
