export type AnalyticsRange = "24h" | "7d" | "30d" | "90d";
export type DowntimeInterval = {
  monitorId: string;
  start: Date;
  end: Date;
};
export type TimeBucket = {
  start: Date;
  end: Date;
};

const rangeMilliseconds: Record<AnalyticsRange, number> = {
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
  "90d": 90 * 24 * 60 * 60 * 1000,
};

export function rangeStart(range: AnalyticsRange, now: Date) {
  return new Date(now.getTime() - rangeMilliseconds[range]);
}

export function checkUptimePercent(checks: number, successfulChecks: number) {
  return checks > 0 ? (successfulChecks / checks) * 100 : null;
}

export function createTimeBuckets(start: Date, end: Date, hourly: boolean): TimeBucket[] {
  const first = new Date(start);
  if (hourly) first.setUTCMinutes(0, 0, 0);
  else first.setUTCHours(0, 0, 0, 0);

  const buckets: TimeBucket[] = [];
  for (let cursor = first; cursor < end;) {
    const next = new Date(cursor);
    if (hourly) next.setUTCHours(next.getUTCHours() + 1);
    else next.setUTCDate(next.getUTCDate() + 1);
    buckets.push({ start: new Date(cursor), end: next });
    cursor = next;
  }
  return buckets;
}

export function mergeDowntimeIntervals(intervals: DowntimeInterval[]): DowntimeInterval[] {
  const byMonitor = new Map<string, DowntimeInterval[]>();
  for (const interval of intervals) {
    if (interval.end <= interval.start) continue;
    const group = byMonitor.get(interval.monitorId) ?? [];
    group.push(interval);
    byMonitor.set(interval.monitorId, group);
  }

  const merged: DowntimeInterval[] = [];
  for (const [monitorId, group] of byMonitor) {
    group.sort((a, b) => a.start.getTime() - b.start.getTime());
    for (const interval of group) {
      const previous = merged.at(-1);
      if (previous?.monitorId === monitorId && interval.start <= previous.end) {
        if (interval.end > previous.end) previous.end = interval.end;
      } else {
        merged.push({ ...interval });
      }
    }
  }
  return merged;
}

export function downtimeMilliseconds(
  intervals: DowntimeInterval[],
  start: Date,
  end: Date,
) {
  return mergeDowntimeIntervals(intervals).reduce((total, interval) => {
    const overlapStart = Math.max(start.getTime(), interval.start.getTime());
    const overlapEnd = Math.min(end.getTime(), interval.end.getTime());
    return total + Math.max(0, overlapEnd - overlapStart);
  }, 0);
}
