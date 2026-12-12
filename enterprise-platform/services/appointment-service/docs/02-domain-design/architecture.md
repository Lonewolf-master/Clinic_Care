# Architecture — Appointment Service (`appointment-svc`)

## 1. System Context

Module M2 operates inside ClinicCare's on-premises, LAN-first microservices architecture. Android tablets and desktop/web browsers connect over HTTPS (TLS 1.2+) through the **API Gateway**, which routes M2 traffic to **`appointment-svc`**.

```mermaid
flowchart LR
    Web["Web Client / Admin Desktop"] --> GW["API Gateway (Auth + Routing)"]
    Tab["10-inch Android Tablet (Online / SQLite Cache)"] --> GW
    GW --> APT["appointment-svc (Module M2)"]

    APT -->|"Sync REST: GET /api/patients/{id}"| PAT["Patient Service (M1)"]
    APT -->|"Sync REST: GET /api/users/{id}"| IDN["Identity Service"]
    APT -->|"Private Schema: appointment_svc"| PG[("Shared PostgreSQL Instance")]

    APT --> OUTBOX["Transactional Outbox"]
    OUTBOX -->|"HTTP metadata-only: approved notification topics"| NOTIF["Notification Service (M10 - delivery disabled)"]
    OUTBOX -->|"No approved consumer mapping"| UNROUTED["UNROUTED events"]
    CLIN["Clinical Service (M3)"] -->|"encounter.finalised HTTP intake (when integrated)"| APT
```

---

## 2. Microservice Boundaries & Database Isolation

- **Database Strategy (`PostgreSQL — shared instance, private schema`):**
  - One shared PostgreSQL instance runs on the clinic server / Docker Compose stack.
  - `appointment-svc` owns schema **`appointment_svc`** exclusively (`appointments`, `queue_entries`, `appointment_history`, `schedule_configs`, `audit_logs`, `processed_events`, `outbox_events`).
  - **Strict `SRS-INT-23` isolation:** No cross-schema SQL queries, no cross-schema views, and no cross-schema SQL foreign keys. `patientId` and `doctorId` are stored as plain `UUID` columns and resolved via REST APIs.
- **Synchronous vs. Asynchronous Split (`SRS-INT-21`, `SRS-INT-22`, `OD-08`):**
  - **Synchronous REST:** Booking, rescheduling, checking in, walk-ins, calling next patient, patient validation (`M1`), doctor validation (`Identity`), and schedule queries—because the user needs immediate confirmation/rejection.
  - **Interim HTTP outbox (`OD-08`):** Only `appointment.booked`, `appointment.rescheduled`, `appointment.cancelled`, `appointment.reminder_due`, and optional `queue.called` route to Notification, and only metadata is sent. Notification records disabled delivery. Clinical and Reporting mappings are not approved; related events remain `UNROUTED`. Async broker selection remains open.

---

## 3. Internal Layered Structure of `appointment-svc`

Agents implementing `enterprise-platform/services/appointment-service/` should organize the service cleanly into domain-separated layers matching the monorepo's backend language:

1. **Transport / HTTP & Real-Time Layer:**
   - REST controllers matching `INT-APT-01..10` + FRS routes.
   - Standard response envelope wrapper + `Correlation-ID` / `requestId` middleware.
   - JWT validation & Role-Based Access Control (RBAC) guards (including `BR-APT-10` Doctor self-queue check).
   - Real-time LAN push handler (WebSocket or SSE channel keyed by `doctorId` for `< 2s` tablet updates).
2. **Application / Use-Case Layer:**
   - Booking & Conflict Validation Service (working hours, breaks, closures, doctor slot conflict, same-patient/date duplicate detection).
   - Rescheduling & History Service.
   - Check-In & Walk-In Queue Numbering Service (transactional daily sequential numbering).
   - Queue Progression & Call-Next Service (state machine guard + single-active-patient lock).
   - Cancellation & No-Show Service (queue resequencing + past-time validation).
   - Schedule Configuration Service.
   - Event Handler (`encounter.finalised`) with idempotency tracking.
3. **Domain Layer:**
   - Pure state transition rules for `Appointment` and `QueueEntry`.
   - Wait-time estimation calculator (`estimatedWaitMinutes`).
   - Privacy truncation formatter (`FirstName L.`) and SMS-safe DTO mapper (`BR-APT-08` / `SRS-SEC-13`).
4. **Infrastructure / Persistence & Integration Layer:**
   - PostgreSQL repositories scoped strictly to `appointment_svc.*`.
   - Outbox / Event Bus publisher + Dead-Letter fallback.
   - HTTP clients (`PatientClient`, `IdentityClient`) with timeouts, retries (reads only), and `Correlation-ID` forwarding.

---

## 4. Real-Time & Offline Client Architecture

- **Online LAN Mode:** Web and 10-inch Android tablet clients receive live queue mutations over WebSocket/SSE (falling back to short-interval polling only if WebSocket fails) to satisfy `TC-APT-006` (`≤ 2s` propagation).
- **Offline Tablet Mode (`SRS §7`, `SRS-INT-31`, `SRS-INT-40`):**
  - Android client maintains an encrypted local SQLite cache storing today + next 7 days of appointments per doctor.
  - While offline, live queue display switches to read-only cached view with a `"Sync required for live queue"` banner (`TC-APT-OFF-03`).
  - Creating **new** appointments offline writes to the local outbox (`TC-APT-OFF-01`) and syncs on reconnect (`TC-APT-OFF-04`); conflicts resolve via server-timestamp last-write-wins (`TC-APT-OFF-02`).
  - Offline local queue-number generation (`FRS UC-APT-02`) remains **disabled** behind a feature flag unless `OD-M2-08` is approved.
