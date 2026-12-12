# Configuration — `appointment-svc`

## 1. Service Environment Variables

| Variable | Example / Default | Purpose |
|---|---|---|
| `PORT` | `3001` | HTTP + WebSocket/SSE listen port |
| `API_PREFIX` | `/api/v1` *(or `/api`)* | Match API Gateway route configuration |
| `DATABASE_URL` | `postgres://clinic:clinic@localhost:5433/clinic_care` (local Docker; Neon URI with `sslmode=require` in production) | Connects `appointment-svc` to shared Postgres scoped to private schema `appointment_svc` |
| `DB_SCHEMA` | `appointment_svc` | Target schema for migrations & queries |
| `CLINIC_TIMEZONE` | `Africa/Douala` *(Cameroon WAT, UTC+1)* | Used for daily queue rollover, past-date checks, and `NO_SHOW` time comparisons (`OD-M2-15`) |
| `IDENTITY_JWT_PUBLIC_KEY` | Empty | Optional pinned PEM public key. When set, it takes precedence over `JWKS_URL`. Keep private signing key material out of Appointment Service. |
| `JWKS_URL` | `http://localhost:3002/api/v1/auth/jwks` for host-run development | IdentityService JWKS endpoint. Enterprise Compose sets `http://identity-service:3002/api/v1/auth/jwks` and Appointment Service fetches/caches the published verification keys; no copied public-key value is required. |
| `STAFF_API_AUDIENCE` | `cliniccare-staff-apis` | Must match IdentityService `ACCESS_TOKEN_AUDIENCE`; checked for pinned-key and JWKS tokens. |
| `JWT_SECRET` | Empty | HS256 test/development token secret; not used for IdentityService tokens. |
| `JWT_ISSUER` | `identity-svc` | Expected `iss` claim; empty = not checked |
| `IDENTITY_INTERNAL_TOKEN` | identity-svc `INTERNAL_SERVICE_TOKEN` | Sent as `X-Internal-Token` on `GET /api/v1/users/{id}` (doctor lookup); that endpoint is ADMIN-only for user tokens |
| `PATIENT_SVC_URL` | `http://patient-svc:8081` | Synchronous patient lookup (`GET /api/patients/{id}`) |
| `IDENTITY_SVC_URL` | `http://identity-svc:8080` | Synchronous doctor validation (`GET /api/users/{id}`) |
| `EVENT_BUS_MODE` / `APPOINTMENT_EVENT_BUS_MODE` | `http` only | Uses the approved interim HTTP outbox. Async broker mode is rejected until `OD-08` is resolved. |
| `NOTIFICATION_SVC_URL` | `http://notification-svc:8084` | Target for `appointment.*` / `queue.called` events in HTTP mode |
| `CLINICAL_SVC_URL` | `http://clinical-svc:8083` | Reserved; no compatible Clinical consumer mapping is approved, so related events remain `UNROUTED` |
| `REPORTING_SVC_URL` | `http://reporting-svc:8085` | Reserved; no compatible Reporting consumer mapping is approved, so related events remain `UNROUTED` |
| `DATABASE_URL` (Neon) | — | Hosted dev database: the Neon **direct** connection string (host without `-pooler`) ending `sslmode=verify-full`. The pooled endpoint cannot be used: the service sets `search_path` as a startup option and the migrator holds a session advisory lock, which transaction pooling does not support. Keep it in the git-ignored `.env` (run with `node --env-file=.env src/server.js`); for Docker Compose set `APPOINTMENT_DATABASE_URL` in the root `.env`. Never put it in `.env.example` |
| `LOG_LEVEL` | `info` | Minimum level written to the JSON log (`debug`, `info`, `warn`, `error`) |
| `API_DOCS_ENABLED` | `true` (`false` when `NODE_ENV=production`) | Serves `/docs` and `/docs/openapi.json` (AGENTS.md §7.3). Keep off in production unless protected |
| `OUTBOX_POLL_INTERVAL_MS` | `1000` | How often the outbox dispatcher looks for due events (it is also woken right after each commit) |
| `OUTBOX_MAX_ATTEMPTS` | `8` | Delivery attempts before an event becomes `DEAD_LETTER` (operational default, not an approved target) |
| `OUTBOX_BASE_DELAY_MS` / `OUTBOX_MAX_DELAY_MS` | `1000` / `300000` | Exponential backoff between attempts (with 50–100 % jitter), capped |

---

## 2. Policy & Feature-Flag Toggles (For Unresolved `OD-M2-*` Decisions)

Expose explicit config flags so behavior can be switched via config without rewriting core code once stakeholders approve `06-decisions/open-decisions.md`:

| Flag | Default (Safe Baseline) | Controlled Open Decision |
|---|---|---|
| `DUPLICATE_SAME_DAY_MODE` | `WARN` | `OD-M2-01` (`WARN` vs `BLOCK`) |
| `QUEUE_NUMBER_SCOPE` | `PER_DOCTOR` | `OD-M2-03` (`PER_DOCTOR` vs `PER_DEPARTMENT` vs `CLINIC_WIDE`) |
| `WALKIN_CREATE_APPOINTMENT` | `true` (`SPEC` baseline) | `OD-M2-05` (`true` vs `false`) |
| `QUEUE_TWO_STEP_CALL` | `false` (`WAITING -> IN_PROGRESS`) | `OD-M2-06` (`false` vs `true` with `CALLED` step) |
| `OFFLINE_QUEUE_WRITES_ENABLED` | `false` (`SRS` read-only cache) | `OD-M2-08` (`false` until PO approves offline numbering) |
| `NOSHOW_GRACE_MINUTES` | `0` | `OD-M2-12` (configurable grace period) |
| `ENABLE_REMINDER_24H` | `true` (event only; `M10` gates SMS) | `OD-M2-09` |
| `ENABLE_QUEUE_CALLED_SMS` | `false` (`Could Have`) | `OD-M2-09` |

**Implementation status** (`src/config.js` `loadPolicies`). Every flag is read once at startup and validated; a bad value stops the service with a message naming the flag.

| Flag | Implemented values | Not available (refused at startup) |
|---|---|---|
| `DUPLICATE_SAME_DAY_MODE` | `WARN` — `409 DUPLICATE_PATIENT_APPOINTMENT` unless the request sends `confirmDuplicate: true`; `BLOCK` — always `409` | — |
| `QUEUE_NUMBER_SCOPE` | `PER_DOCTOR`, `CLINIC_WIDE` | `PER_DEPARTMENT` (departments undefined, `OD-M2-04`) |
| `WALKIN_CREATE_APPOINTMENT` | `true` | `false` (QueueEntry-only walk-ins need a schema change, `OD-M2-05`) |
| `QUEUE_TWO_STEP_CALL` | `false`, `true` (adds `CALLED` and `PUT /queue/{id}/start`) | — |
| `OFFLINE_QUEUE_WRITES_ENABLED` | `false` | `true` (offline numbering unapproved, `OD-M2-08`) |
| `NOSHOW_GRACE_MINUTES` | any whole number ≥ 0 | — |
| `ENABLE_REMINDER_24H` | `true`, `false` | — |
| `ENABLE_QUEUE_CALLED_SMS` | `false`, `true` | — |

Changing `QUEUE_NUMBER_SCOPE` mid-day mixes numbering for that day; change it outside clinic hours.

---

## 3. Initial Clinic Schedule Seed (`Schedule Configuration`)

Seeded on first startup if `appointment_svc.schedule_configs` is empty (editable via `PUT /api/schedule-config` by `Admin` only):
- `workingDays`: `["MON", "TUE", "WED", "THU", "FRI", "SAT"]`
- `startTime`: `"08:00"`, `endTime`: `"17:00"`
- `slotDurationMin`: `15`
- `breakPeriods`: `[{"from": "13:00", "to": "14:00"}]`
- `appointmentTypes`: `["OPD", "ANC", "Emergency", "Follow-Up", "Procedure"]`
- `blockedDates`: `[]`
