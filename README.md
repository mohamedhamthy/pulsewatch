# PulseWatch

PulseWatch is a website and API uptime-monitoring SaaS application built with the Next.js App Router. It includes team-scoped monitor management, scheduled checks, incident workflows, analytics, notification processing, realtime dashboard updates, and shareable status pages.

## Features and stack

- **Product UI:** responsive dashboard, monitor and incident management, analytics, notification preferences, status-page editor, and public status pages.
- **Application:** Next.js 16, React, TypeScript, Tailwind CSS, Recharts.
- **Persistence/auth:** PostgreSQL, Prisma, Auth.js, bcrypt, Zod.
- **Monitoring/realtime:** Node.js worker, BullMQ, Redis, standalone Socket.IO service.
- **Email:** optional SMTP/Nodemailer provider with BullMQ retries.

The UI reports actual persisted records for monitors, incidents, analytics, and status pages. There are no fabricated monitoring values in analytics. Demo/profile settings outside these backed features remain browser-local.

## Local setup

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env`. For local development, set `DATABASE_URL` and `REDIS_URL`, a random `AUTH_SECRET` (at least 32 characters), a separate random `MONITOR_HEADERS_KEY` (at least 32 characters), `AUTH_URL=http://localhost:3000`, and `AUTH_TRUST_HOST=true`.
3. Configure every `SMTP_*` setting before account verification or password recovery can send messages.
4. To start the full local development stack, run `docker compose up --build`. Compose starts PostgreSQL and Redis, runs migrations, then starts the Next.js app, monitor/email worker, and standalone Socket.IO service.
5. To run processes separately, start PostgreSQL and Redis, run `npm run db:generate` and `npm run db:migrate:dev`, then start `npm run dev`, `npm run worker:dev`, and `npm run realtime:dev` in separate terminals. Compiled entry points are `npm run worker:build && npm run worker` and `npm run realtime:build && npm run realtime`.
6. To create a first owner, set `SEED_OWNER_NAME`, `SEED_OWNER_EMAIL`, and a unique `SEED_OWNER_PASSWORD` (12-72 characters) in `.env`, then run `npm run db:seed`.

The seed command never prints or sets a default password. Registration creates an owner and workspace, stores only a bcrypt password hash, and requires email verification. Auth.js uses secure cookies and a signed session token whose revocation state is tracked in PostgreSQL. All monitor API requests re-check the session and team membership on the server.

The worker exposes `GET /healthz` on port `3031`. Monitor intervals are constrained to 60-3600 seconds. A stable BullMQ job scheduler is reconciled every 15 seconds, so edits, pauses, and deletions are reflected without running a worker inside a web request. Each monitor is protected by a Redis distributed lock. Retryable failures use three attempts with exponential backoff; a monitor only transitions to DOWN after its configured consecutive-failure threshold (default two), and an outage incident is created only on the transition. A successful check resolves the open incident.

## Incidents, notifications and realtime

Incidents are team-scoped and move through Investigating, Identified, Monitoring, and Resolved. Manual updates create timeline entries and audit events. The monitor worker creates one incident when a monitor first crosses its configured failure threshold, and recovery closes the open incident. Team/user notifications and realtime events are written transactionally to PostgreSQL; the worker drains the event outbox and routes notifications to the email queue.

Socket.IO runs as a separate Node process (`npm run realtime:dev`, compiled as `npm run realtime`). It verifies the Auth.js encrypted session cookie, checks the corresponding unexpired database session, and joins a private room per session. For each event, it rechecks current verified team memberships or the target user’s active sessions before emitting. It does not broadcast to global rooms. The realtime process subscribes to the Redis channel `pulsewatch:realtime:events:v1`; every realtime replica must subscribe to this channel. Configure `REALTIME_ALLOWED_ORIGINS` as a comma-separated exact origin allowlist and `NEXT_PUBLIC_REALTIME_URL` for the browser client. Production should reverse-proxy the Socket.IO WebSocket upgrade path (`/socket.io`) through the application’s origin so the Auth.js cookie is available; allow WebSocket upgrades and keep the origin allowlist aligned. The browser uses WebSocket transport, so polling-session stickiness is not required.

Email notifications use the existing SMTP/Nodemailer configuration. Users must opt in and set incident/recovery preferences. The worker queues email using stable notification IDs, applies five attempts with exponential backoff, and records provider acceptance only after the configured mail server accepts the recipient. “Accepted” is not a guarantee of inbox delivery. SMTP cannot provide exactly-once delivery if the process crashes after provider acceptance but before the database confirms it; retrying that ambiguous case can result in a duplicate message.

## Monitor API

- `GET` / `POST` `/api/v1/monitors`
- `GET` / `PATCH` / `DELETE` `/api/v1/monitors/[id]`
- `GET` / `POST` `/api/v1/monitors/[id]/checks`
- `POST` `/api/v1/monitors/[id]/pause`
- `POST` `/api/v1/monitors/[id]/resume`

Monitor list responses are paginated and contain only public configuration fields. Custom request headers are authenticated-encrypted in the database and are never serialized to clients. Checks reject local/private/reserved IP ranges, resolve every hostname before connecting, pin a validated address for the socket connection, and do not follow redirects.

## Analytics and public status pages

Analytics are calculated from stored monitor checks and incident timestamps. Check uptime is the ratio of successful to recorded checks; it is not time-weighted. A period with no checks has no uptime percentage. Downtime uses persisted incident intervals and is clipped to the selected window, merged per monitor, and displayed as monitor-minutes. Missing checks never imply downtime. See [docs/database.md](./docs/database.md#analytics-methodology).

Status pages are team-owned and can be private or public. Public routes only resolve pages whose visibility is public. They expose selected monitor names/status, check-success history, incident status/timing, and explicitly published updates; they do not return monitor URLs, internal failure details, request headers, or private incident updates.

## Operations, reliability and data retention

- Apply committed migrations with `npm run db:migrate:deploy` in deployment.
- Monitor checks and audit events are retained until an operator configures a retention job. Establish a retention policy before production scale (for example, short-lived high-resolution check data and longer-lived incident/audit records).
- `RateLimitBucket` rows expire logically by time; periodically delete expired rows in production.
- Scheduled and manual checks share the same SSRF-safe request checker. The checker validates DNS results and pins a public address for the connection; redirects are rejected.
- API-key authentication and background retention jobs are not included.
- Never log passwords, reset/verification tokens, API keys, or custom request-header values.
- Production images and service health checks are described in [compose.production.yaml](./compose.production.yaml). Copy the environment template, set non-placeholder secrets, use a PostgreSQL-hosted `DATABASE_URL` and password-protected Redis `REDIS_URL`, set `APP_URL` to the public HTTPS origin, then run `docker compose -f compose.production.yaml up --build`. Put an HTTPS reverse proxy in front of the app and proxy `/socket.io` WebSocket upgrades to the internal `realtime:3032` service.
- The production Compose file does not publish PostgreSQL, Redis, worker, or realtime ports to the host. Persistent volumes are configured for PostgreSQL and Redis.

## Project documentation

- [Architecture](./docs/architecture.md)
- [Database and analytics methodology](./docs/database.md)
- [API reference](./docs/api.md)
- [Security notes and remaining controls](./docs/security.md)
- [Environment template](./.env.example)

## Validation

Run `npm run lint`, `npx tsc --noEmit`, `npm run worker:build`, `npm run realtime:build`, `npm test`, `npm run db:validate`, `npm run build`, and `npm run test:e2e`. GitHub Actions runs lint, type checks, unit tests, Playwright smoke tests, worker/realtime compiles, Prisma validation, and the production build; it does not deploy. Unit tests cover analytics missing-data behavior, status-page input validation, incident transitions, notification job idempotency/retry bounds, Socket.IO cookie authentication, audience authorization, scheduler/retry policies, and SSRF checks. Playwright currently covers marketing/auth-route rendering and unauthenticated dashboard redirect. Database/Redis-backed flows (registration through incident recovery/public page), Docker image builds, and database migration execution still require verification in an environment with Docker and configured PostgreSQL/Redis.
