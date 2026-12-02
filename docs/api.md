# API reference

JSON errors use `{ "error": { "code": "...", "message": "..." } }`; successful responses use `{ "data": ... }` and list routes may include `meta`.

All `/api/v1` routes below require a verified Auth.js session and enforce membership in the current user's default team. They are browser/session APIs, not a public API-key contract.

## Monitors

- `GET /api/v1/monitors?page=&pageSize=&search=&status=&type=&sortBy=&sortOrder=`
- `POST /api/v1/monitors`
- `GET`, `PATCH`, `DELETE /api/v1/monitors/[id]`
- `GET`, `POST /api/v1/monitors/[id]/checks`
- `POST /api/v1/monitors/[id]/pause`
- `POST /api/v1/monitors/[id]/resume`

Monitor create/update bodies are validated with Zod. Sensitive custom request headers are encrypted at rest and omitted from responses.

## Incidents and notifications

- `GET /api/v1/incidents?page=&pageSize=&search=&status=&severity=`
- `GET /api/v1/incidents/[id]`
- `POST /api/v1/incidents/[id]/updates` (status, severity, timeline text, and optional `publishPublicly`)
- `GET /api/v1/notifications?filter=&limit=`
- `PATCH /api/v1/notifications/[id]`
- `POST /api/v1/notifications/read-all`
- `GET`, `PATCH /api/v1/notifications/preferences`

## Analytics and status pages

- `GET /api/v1/analytics?range=24h|7d|30d|90d&monitorId=`
- `GET`, `POST /api/v1/status-pages`
- `GET`, `PATCH`, `DELETE /api/v1/status-pages/[id]`
- Public HTML page: `GET /status/[slug]`
- Liveness probe: `GET /api/healthz`

Status-page writes validate that every selected monitor belongs to the current team. Public pages expose only selected monitor names/statuses, check aggregates, public incident fields, and explicitly public timeline updates.
