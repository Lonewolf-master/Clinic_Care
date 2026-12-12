# Audit & Observability — Module M2

## 1. Append-Only Audit Logging (`appointment_svc.audit_logs`)

Per `CC-M2-SPEC-v1.0` §2.5, §5.2 and `CC-M2-CONS-v1.1` §6.2 & §13 (`OD-M2-17`), record immutable audit entries (never updated/deleted) for:
- Appointment booked (`BOOKED`), rescheduled (`RESCHEDULED` — also in `appointment_history`), cancelled (`CANCELLED` + reason), checked in (`CHECKED_IN`), marked no-show (`NO_SHOW` — required by `FR-APT-05`), and completed (`COMPLETED`).
- Queue entry created (`QUEUE_CREATED`), called (`QUEUE_CALLED`), consultation started (`QUEUE_STARTED`), or cancelled (`QUEUE_CANCELLED`). Admin queue overrides are not permitted under approved `OD-M2-18`.
- Schedule configuration changes (`SCHEDULE_CONFIG_UPDATED` + `updatedBy` + `updatedAt`).

**Audit Fields:** `auditId`, `entityType`, `entityId`, `action`, `actorId` (JWT user), `actorRole`, `correlationId`, `metadata` (non-PHI JSON diff/reason), `createdAt`.

---

## 2. Structured Logging & Distributed Tracing (`SRS-INT-24`)

- Emit structured JSON logs to `stdout` (collected by container runtime).
- Include `correlationId` (`X-Correlation-ID`), `requestId`, `service: "appointment-svc"`, HTTP method/path, status code, and latency (`durationMs`).
- **Log Redaction Rule (`SRS-SEC-12`):** Never log patient names, phone numbers, `reason` text, or JWT bearer tokens. Log UUIDs (`appointmentId`, `patientId`, `doctorId`) only.

---

## 3. Operational Metrics & Alerts

- **Health Checks (implemented):** `GET /health/live` — process is up, never touches the database. `GET /health/ready` — `200` only when PostgreSQL answers and every file in `migrations/` is recorded in `schema_migrations`; otherwise `503 SERVICE_UNAVAILABLE` with `details.checks` (`database`, `migrations`). `GET /health` is a deprecated alias of ready. Docker `HEALTHCHECK` uses `/health/ready`.
- **Logging (implemented, `src/logger.js`):** one JSON object per line on stdout with `timestamp`, `level`, `service`, `env`, `message`, plus context (`correlationId`, `component`). Each request logs `method`, route pattern (e.g. `/api/appointments/:id` — never the query string), `status`, `durationMs`, `userRole`. Bodies, tokens and patient names/phones/reasons are never logged. `LOG_LEVEL` = `debug`|`info`|`warn`|`error` (default `info`). Outbox dead letters log at `error` with `[outbox] ALERT`.
- **Key Metrics to Expose/Track:**
  - Request latency p50/p95/p99 per endpoint (alert if `POST /appointments` or `GET /queue` approaches `2000ms` SLA).
  - Outbox queue depth & `DEAD_LETTER` count (alert Admin immediately on dead-letter events per `SRS-INT-29`).
  - Downstream client failure rates (`PatientClient`, `IdentityClient`, `Notification` webhook).
  - Business metrics fed via `appointment.completed` & no-show logs to `M8`: patient wait time (`calledAt - checkedInAt`), consultation duration (`completedAt - calledAt`), and no-show rate.
