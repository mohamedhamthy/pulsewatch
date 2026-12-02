# Architecture

PulseWatch separates the interactive Next.js application from scheduled monitoring and realtime fanout:

- **Next.js App Router** serves the dashboard, public status pages, Auth.js flows, and authenticated versioned Route Handlers.
- **PostgreSQL / Prisma** is the system of record for users, teams, monitors, check history, incidents, notification state, and public status-page configuration.
- **BullMQ / Redis** schedules monitor checks and retries notification delivery. The worker is an independently started Node process; request handlers do not run periodic checks.
- **Monitor worker** uses the shared SSRF-safe HTTP checker, persists checks and incident transitions transactionally, and polls the notification and realtime outboxes.
- **Socket.IO service** runs separately, verifies the Auth.js cookie and live database session, and only emits events to sessions whose user is still a member of the event's team.
- **SMTP/Nodemailer** is an optional notification provider. Delivery is reported as accepted only after the configured SMTP server accepts the recipient.

Monitor state, incident transitions, notification records, and realtime outbox rows are committed in the same database transaction. Queue/outbox delivery is at-least-once: events and mail consumers must tolerate duplicate delivery after process interruption.

## Local services

Run `docker compose up --build` for the development stack. Run `npm run dev`, `npm run worker:dev`, and `npm run realtime:dev` separately when PostgreSQL and Redis are available. Production containers and health checks are defined in `compose.production.yaml`; the realtime service is internal and should be reached through a reverse proxy that supports WebSocket upgrades.

## Scaling and operations

Every worker replica shares Redis scheduling and per-monitor locks. Every realtime replica subscribes to the same Redis channel and rechecks authorization before fanout. Back up PostgreSQL and Redis persistence, monitor worker/outbox lag, and configure log aggregation and retention before production use.
