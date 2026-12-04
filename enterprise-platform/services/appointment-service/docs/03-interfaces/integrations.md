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
- **Clinical Service (`M3`):** Receives `appointment.checked_in` and `appointment.started` (`queue.consultation_started`), and sends `encounter.finalised` back when the doctor finishes the clinical encounter.
- **Notification Service (`M10`):** Receives `appointment.booked`, `appointment.rescheduled`, `appointment.cancelled`, `appointment.reminder_due`, and optional `queue.called`. Owns SMS gateway integration (`OD-05`).
- **Reporting Service (`M8`):** Receives `appointment.completed` (wait time, consult duration) and consumes/queries aggregated no-show metrics (`FR-RPT-01`).
- **Offline Sync Service (`M10 SYN`):** Syncs SQLite outbox batches from Android tablets (`SRS-INT-31`, `SRS-INT-40`, `SRS-PERF-02`).
