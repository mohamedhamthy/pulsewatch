# Database and analytics

Prisma models cover `User`, Auth.js `Account`/`Session`/`VerificationToken`, `Team`/`TeamMember`, `Monitor`/`MonitorCheck`, `Incident`/`IncidentUpdate`, `Notification`/`NotificationPreference`, `StatusPage`/`StatusPageMonitor`, `ApiKey`, `AuditLog`, `RateLimitBucket`, and `RealtimeEventOutbox`.

The migration `20261202100000_status_page_publication` adds `IncidentUpdate.isPublic` and optional status-page branding. Incident updates are private by default. System outage/recovery messages are explicitly public; manual updates require the author to opt in.

## Analytics methodology

- For each window, check uptime is `successful persisted checks / all persisted checks * 100`. It is sample-weighted, not time-weighted. Missing checks are not counted as either success or downtime.
- When a window contains zero checks, uptime and response statistics are `null` and the UI shows that there is no data.
- Average/minimum/maximum response time use non-null response times stored on check records in the selected window.
- Downtime is computed from persisted incident intervals and clipped to the selected window. Overlapping intervals for the same monitor are merged. Aggregate downtime is expressed in monitor-minutes, so outages on two monitors at once count separately.
- Incident frequency uses persisted `startedAt` values. Active incidents contribute downtime through the current query time.
- Time-series buckets use UTC hour boundaries for 24 hours and UTC day boundaries for longer ranges.

Analytics are scoped to the current user's default team. Data retention is not automated; operators should set a retention policy for high-resolution check records, audit records, outbox rows, and expired rate-limit buckets.
