# Security notes

- **Authentication:** Auth.js encrypted session cookies are checked against unexpired PostgreSQL sessions; verified email is required for dashboard access. Passwords are stored as bcrypt hashes.
- **Authorization:** Route Handlers recheck team membership and role server-side. Resource queries are scoped to the current team; status-page monitor IDs are validated against that team.
- **SSRF:** Monitor targets allow HTTP/HTTPS only, reject local/private/reserved destinations, resolve and validate DNS addresses, pin the approved address for the request, and reject redirects.
- **Secrets:** `AUTH_SECRET`, `MONITOR_HEADERS_KEY`, SMTP credentials, database URLs, and Redis credentials must be provided through deployment secrets/environment, never committed. Header values are encrypted at rest and are not serialized into monitor DTOs.
- **Rate limiting and audit:** Sensitive create/update workflows use server-side validation, limits, and audit records. Database-backed rate-limit rows need scheduled cleanup.
- **Realtime:** Socket.IO requires an Auth.js cookie and live session. Each event is checked against current user/team authorization before emission; no global event room is used. Configure exact allowed origins and a reverse proxy for WebSocket upgrades.
- **Public data:** Private status pages resolve to not-found. Public routes query only pages marked public and only their selected monitors; private incident updates, monitor URLs, request headers, failure details, and internal incident summaries are not included.
- **Email:** SMTP acceptance is not inbox delivery. A crash after provider acceptance and before database confirmation may cause a retry and duplicate email.

## Remaining production controls

This repository does not yet include MFA, user-configurable API-key authentication, automated data-retention jobs, a dedicated secrets manager integration, or external penetration-test results. Deploy behind HTTPS, configure backups and database/Redis access controls, restrict egress, alert on worker/outbox lag, and perform operational security review before handling production customer data.

The current dependency audit reports eight high-severity advisories, including Nodemailer and Prisma toolchain dependency advisories. npm reports no non-breaking fix for the current package versions. Mail construction has been hardened with structured addresses, bounded/sanitized subjects, and `disableFileAccess`/`disableUrlAccess`, but this does not remove the dependency advisories. Before production email delivery, replace/update the affected provider/toolchain to patched releases and rerun `npm audit`.
