# External Service Integrations — Module M2

## 1. Synchronous REST Dependencies (`SPEC §6.3`, `SRS-INT-21`)

| Target Service | Endpoint Called by `appointment-svc` | When Called | Purpose & Failure Behavior |
|---|---|---|---|
| **Patient Service (`M1`)** | `GET /api/patients/{patientId}` | Booking, Reschedule, Check-in, Walk-in | Verifies patient exists and is `ACTIVE`; retrieves full name (for calendar + truncated `FirstName L.` queue display) and `phoneNumber` (for SMS event payload). Missing/inactive → `404 PATIENT_NOT_FOUND`. |
| **Patient Service (`M1`)** *(UI / Search)* | `GET /api/patients?q=...` | Booking / Check-in / Walk-in screen | Frontend (or BFF/Gateway) searches patients by name, `clinicId`, or phone; if absent during walk-in, redirects nurse to `M1` registration. |
| **Identity Service** | `GET /api/users/{doctorId}` | Booking, Reschedule, Walk-in | Verifies user exists and holds `Doctor` role. Missing/wrong role → `404 DOCTOR_NOT_FOUND`. |

### HTTP Client Requirements
- Forward `Authorization: Bearer <token>` (or service token) and `X-Correlation-ID` (`SRS-INT-24`).
- Configure strict timeouts (e.g., `2s` connect/read so `appointment-svc` remains well inside the `≤ 2s` p95 `NFR-PERF-01` budget).
- Internal mTLS (`SRS-INT-12`) is `[PROPOSED]` — make TLS/client-cert support configurable via environment variables.

---

## 2. API Gateway Integration
- Gateway terminates client HTTPS (TLS 1.2+), validates/forwards JWT claims (`userId`, `role`, `language`), and routes M2 endpoints to `appointment-svc`.
- Enforce RBAC **both** at the API Gateway (coarse route level) and inside `appointment-svc` (fine-grained business rules like `BR-APT-10` own-queue ownership).

---

## 3. Downstream Service Handoffs
- **Clinical Service (`M3`):** No compatible event consumer contract is approved for `appointment.checked_in` or `appointment.started`; these outbox events remain `UNROUTED`. `encounter.finalised` ingress is not implemented here.
- **Notification Service (`M10`):** The HTTP adapter routes only `appointment.booked`, `appointment.rescheduled`, `appointment.cancelled`, `appointment.reminder_due`, and optional `queue.called` to `/internal/events`. It sends a metadata-only envelope; dispatch remains disabled pending provider/content decisions (`OD-05`).
- **Reporting Service (`M8`):** No compatible `appointment.completed` consumer contract is approved; those outbox events remain `UNROUTED`. Reporting integration remains deferred.
- **Offline Sync Service (`M10 SYN`):** Syncs SQLite outbox batches from Android tablets (`SRS-INT-31`, `SRS-INT-40`, `SRS-PERF-02`).

---

## Identity Service (M9, identity-svc) — implemented contract

- **Tokens:** RS256 JWTs from `POST /api/v1/auth/login` on identity-svc. Claims used here: `sub` (user UUID = doctorId for doctors), `role`, `username` (shown as name), `iss = identity-svc`, and `aud`. The verifier checks `aud` against `STAFF_API_AUDIENCE`, which must match Identity's `ACCESS_TOKEN_AUDIENCE` (`cliniccare-staff-apis` by default). Compose configures `JWKS_URL` to Identity's `/api/v1/auth/jwks`; Appointment Service caches the published keys and does not call Identity for per-request token introspection. A pinned `IDENTITY_JWT_PUBLIC_KEY` remains an optional alternative.
- **Role names** are identity-svc's: `DOCTOR`, `NURSE`, `LABORATORY`, `PHARMACY`, `CASHIER`, `ADMIN`. A password-change token has no `role` and is refused (401).
- **Doctor lookup:** `GET /api/v1/users/{id}` (operationId `getUser`) with `X-Internal-Token: <IDENTITY_INTERNAL_TOKEN>` and `X-Service-Name: appointment-svc`. 404, a non-DOCTOR role or `isActive: false` → `404 DOCTOR_NOT_FOUND`; unreachable / 5xx → `503`.
- **Known limit:** a role change or deactivation in identity-svc takes effect here when the access token expires (≤ 15 min), because tokens are verified locally. identity-svc offers `POST /api/v1/internal/auth/validate` if immediate revocation becomes a requirement.
