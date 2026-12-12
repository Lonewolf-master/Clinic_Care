# ClinicCare Frontend API Reference

This document summarizes the operations currently exposed by the API
Gateway's unified OpenAPI document. The Gateway OpenAPI document is the
source of truth for request schemas, parameters, security requirements,
response schemas, and status codes; use the Swagger UI for those details.

## Base URLs

| Environment | API base URL |
|---|---|
| Local development | `http://localhost:8000` |
| Current EC2 deployment (HTTP) | `http://16.170.211.187` |
| Production with a domain and TLS | `https://<production-domain>` |

Operations use the `/api/v1` prefix unless the path below says otherwise.
For example:

```text
GET http://localhost:8000/api/v1/appointments
```

In the deployed frontend, requests should use the same public origin as the
frontend so Nginx can proxy API, health, Swagger, and OpenAPI requests to the
API Gateway. The frontend reads `VITE_API_GATEWAY_URL` as the API origin and
uses the full paths from the OpenAPI contract (including `/api/v1` where
applicable). Leave it unset to use the current origin; if set, provide only an
origin such as `https://clinic.example.com`, not a path suffix.

## Swagger and OpenAPI

- Local Swagger UI: `http://localhost:8000/api-docs/`
- Local unified OpenAPI JSON: `http://localhost:8000/docs/all.json`
- Local Gateway-only OpenAPI JSON: `http://localhost:8000/docs/gateway.json`
- EC2 Swagger UI: `http://16.170.211.187/api-docs/`
- EC2 unified OpenAPI JSON: `http://16.170.211.187/docs/all.json`

For production, replace the EC2 HTTP URLs with the HTTPS domain once TLS is
configured. Swagger includes schemas, parameter definitions, response details,
and the interactive "Try it out" feature.

## Gateway route-mount inventory

The Gateway mount prefixes, target environment variables, and rewrite behavior
below are sourced from `enterprise-platform/gateway/api-gateway/src/config/services.json`.
Service health, documentation, and internal routes are not public Gateway mounts.
All targets are conditional on the corresponding service being configured and
reachable; Maternity is omitted unless `MATERNITY_SVC_URL` is set.

| Module | Public Gateway prefix(es) | Target variable | Upstream path behavior |
|---|---|---|---|
| M1 Patient Management | `/api/v1/PatientServices`, `/api/v1/patient-auth`, `/api/v1/patient-portal` | `PATIENT_SERVICE_URL` | Staff `/PatientServices` is rewritten to `/api/v1/patients`; auth and portal prefixes pass through unchanged. |
| M2 Appointment & Queue | `/api/v1/appointments`, `/api/v1/queue`, `/api/v1/schedule-config` | `APPOINTMENT_SERVICE_URL` | `/api/v1` is rewritten to `/api`. |
| M3 Clinical / EMR | `/api/v1/encounters`, `/api/v1/icd10` | `CLINICAL_SERVICE_URL` | Passed through unchanged. |
| M4 Laboratory | `/api/v1/test-catalogue`, `/api/v1/lab-requests` | `LABORATORY_SERVICE_URL` | Passed through unchanged. |
| M5 Pharmacy & Inventory | `/api/v1/drugs`, `/api/v1/inventory`, `/api/v1/prescriptions` | `PHARMACY_SERVICE_URL` | Passed through unchanged. |
| M6 Billing & Invoicing | `/api/v1/billing` | `BILLING_SERVICE_URL` | Passed through unchanged. |
| M7 Reporting & Analytics | `/api/v1/reports` | `REPORTING_SERVICE_URL` | Passed through unchanged. |
| M8 Notifications & Alerts | `/api/v1/notifications` | `NOTIFICATION_SERVICE_URL` | Passed through unchanged. |
| M9 Identity, Access & Audit | `/api/v1/auth`, `/api/v1/users`, `/api/v1/security`, `/api/v1/backup`, `/api/v1/audit-logs` | `IDENTITY_SERVICE_URL` | Passed through unchanged. |
| M10 Maternity & ANC | `/api/v1/maternity` | `MATERNITY_SVC_URL` | Passed through unchanged; route is registered only when configured and staff bearer tokens are forwarded only under the Gateway HTTPS/loopback policy. |

## Authentication

Most operations use the `bearerAuth` security scheme. Obtain an access token
through the authentication flow available in the deployed API, then send:

```http
Authorization: Bearer <access-token>
```

The public Identity JWKS operation is documented below. Operations that require
service-to-service credentials or special headers are described in their
individual Swagger operation definitions. Do not put credentials or real
tokens in this document or frontend source.

## API operations

`Proposed` in an operation name is copied from the OpenAPI contract. Treat it
as planned/contracted behavior, not confirmation that the implementation is
available in production. All request bodies, parameter requirements, response
codes, and response schemas are available by selecting the operation in
Swagger.

### Gateway

| Method | Path | Operation |
|---|---|---|
| GET | `/health` | API Gateway liveness check |
| GET | `/health/live` | API Gateway liveness probe |
| GET | `/health/ready` | API Gateway readiness probe (Gateway process only; does not assert upstream health) |

### M1 — Patient Management

| Method | Path | Operation |
|---|---|---|
| POST | `/api/v1/PatientServices` | Register a new patient |
| GET | `/api/v1/PatientServices` | Search for patients with filtering and pagination |
| POST | `/api/v1/PatientServices/offline-registrations` | Manually synchronize an ordered registration batch |
| GET | `/api/v1/PatientServices/{patientId}` | Retrieve patient details by ID |
| PUT | `/api/v1/PatientServices/{patientId}` | Update patient details |
| PATCH | `/api/v1/PatientServices/{patientId}/deactivate` | Deactivate a patient record |
| GET | `/api/v1/PatientServices/{patientId}/photo` | Download patient photo (JPEG) |
| PUT | `/api/v1/PatientServices/{patientId}/photo` | Upload patient photo (JPEG) |
| GET | `/api/v1/PatientServices/{patientId}/barcode` | Retrieve patient barcode data |
| GET | `/api/v1/PatientServices/{patientId}/history` | Get patient history |

The frontend patient-search tab targets the current PatientService implementation:
it sends a non-empty `q` value with `page` and `pageSize`. The service detects
name, patient ID, ClinicCare ID, phone, and date-of-birth searches from `q`, and
returns the patient list in `data` with pagination in `meta`. This differs from
the checked-in OpenAPI definition, which describes `name`, `status`, `fromDate`,
and `toDate` filters and a `data.items` response. Confirm the deployed contract
before relying on the search UI against a different PatientService version.

The Gateway rewrites the staff prefix `/api/v1/PatientServices` to the mounted
PatientService route `/api/v1/patients`. The separate `/api/v1/patient-auth`
and `/api/v1/patient-portal` prefixes are forwarded unchanged.

The patient-registration tab targets the current PatientService implementation.
It requires first/last name, date of birth, sex, primary phone, next-of-kin
name/phone, and village/neighbourhood; additional contact and patient details
are optional. A duplicate response presents candidates and permits selecting
an existing record only; the UI does not offer a new-record override, merge,
or link action. The frontend resends the exact fields from the original
submission, and the service rechecks the selected record against them: HTTP 200
confirms the same patient ID was selected, HTTP 201 means a new record was
created, and a stale selection returns HTTP 409 without creating a patient.
The registration operation in the checked-in OpenAPI definition documents
this runtime contract.

Patient search opens a typed patient-detail workflow for the authorized
record. It loads the individual record and, when the signed-in user has the
matching permissions, supports photo download/upload and user-triggered
barcode generation. Photo uploads are JPEG-only and capped at 2 MiB. The
staff-facing frontend does not implement patient self-service login or portal
pages; those APIs are explicitly outside this P1 staff-workflow scope.

The Nurse workspace provides a JSON batch form for `/offline-registrations`,
gated by the `offlineSync` permission. It submits 1–100 ordered,
idempotency-keyed operations and displays the server's per-operation outcomes.
This is manual synchronization only: it does not capture registrations while
offline, store a local queue, or provide Sync Service/Android queue replay.
The Admin workspace provides a separate deactivation correction form, gated by
the Admin-only `deactivate` permission. It requires the patient ID and reason;
it does not grant patient search or record-read access. PatientService remains
the authorization and validation authority for both writes.

### M2 — Appointment & Queue

| Method | Path | Operation |
|---|---|---|
| POST | `/api/v1/appointments` | Book an appointment |
| GET | `/api/v1/appointments` | Calendar — appointments for a doctor or patient over a day or range |
| PUT | `/api/v1/appointments/{id}/cancel` | Proposed: cancel an appointment |
| PUT | `/api/v1/appointments/{id}/reschedule` | Proposed: move an appointment to another date/slot |
| GET | `/api/v1/appointments/{id}/history` | Proposed: change history of one appointment |
| PUT | `/api/v1/appointments/{id}/no-show` | Proposed: record that the patient did not come |
| PUT | `/api/v1/appointments/{id}/checkin` | Check a scheduled patient in and add them to the queue |
| GET | `/api/v1/queue` | Retrieve the queue snapshot for a clinic day |
| GET | `/api/v1/queue/stream` | Authenticated live queue change notifications (Server-Sent Events) |
| POST | `/api/v1/queue/walk-in` | Proposed: add a walk-in patient to today's queue |
| PUT | `/api/v1/queue/{queueEntryId}/call` | Proposed: call the patient (call next) |
| PUT | `/api/v1/queue/{queueEntryId}/start` | Proposed: start the consultation of a called patient |
| PUT | `/api/v1/queue/{queueEntryId}/cancel` | Proposed: remove a waiting patient from the queue |
| GET | `/api/v1/schedule-config` | Proposed: read the clinic schedule |
| PUT | `/api/v1/schedule-config` | Proposed: replace the clinic schedule |

Appointment history and no-show actions are attached to the doctor and nurse
workspaces and gated by `VIEW_APPOINTMENT_HISTORY` and `MARK_NO_SHOW`. The
queue view subscribes to the approved authenticated SSE stream after its first
snapshot and re-fetches when changes arrive; it keeps manual refresh available
when streaming is unavailable. The stream is process-local, so multi-replica
deployments require a shared channel. Schedule-config is not exposed as a staff
workflow while OD-M2-15 and the schedule operations remain proposed.
The appointment and queue read actions use dedicated staff-facing views. The
calendar requests a single `date` for day view or a bounded `from`/`to` range
for week/month views, with an optional status and the required provider ID for
non-Doctor users. Cashier sees only date, time, appointment type, and status;
Admin calendar access remains excluded. The queue page requests one clinic
date, shows an ordered snapshot, and refreshes automatically while connected.
Admin may view any queue and retain check-in/walk-in actions, but cannot
progress or cancel queue entries.

### M3 — Clinical / EMR

The Clinical Service is registered in the current Gateway configuration and
included in the unified OpenAPI document. Its operations are currently marked
`x-decision-status: proposed` in the OpenAPI metadata, while the backend
routes are built and wired in the portal (triage vitals, encounter details,
ICD-10 search, diagnosis add/remove, and encounter workflows gated by Identity
permission codes). Operations marked
`Proposed` display "Needs confirmation" and remain runnable for system testing
while final contract approval is confirmed. Internal service-to-service routes
(`/api/v1/internal/*`) are not exposed through the Gateway.

| Method | Path | Operation |
|---|---|---|
| GET | `/api/v1/encounters` | List encounters |
| POST | `/api/v1/encounters` | Create an encounter |
| GET | `/api/v1/encounters/{id}` | Encounter view |
| PUT | `/api/v1/encounters/{id}/soap` | Save SOAP note sections |
| POST | `/api/v1/encounters/{id}/vitals` | Record vital signs |
| POST | `/api/v1/encounters/{id}/diagnoses` | Add an ICD-10 diagnosis |
| DELETE | `/api/v1/encounters/{id}/diagnoses/{diagnosisId}` | Remove a diagnosis |
| POST | `/api/v1/encounters/{id}/finalise` | Finalise an encounter |
| POST | `/api/v1/encounters/{id}/unlock` | Unlock a finalised encounter (admin) |
| POST | `/api/v1/encounters/{id}/prescriptions` | Create a prescription |
| POST | `/api/v1/encounters/{id}/lab-requests` | Request a lab test |
| POST | `/api/v1/encounters/{id}/referrals` | Refer the patient |
| GET | `/api/v1/icd10/search` | Search the ICD-10 catalogue |

### M10 — Maternity & ANC

The Maternity Service is registered in the current Gateway configuration and
included in the unified OpenAPI document. It is only routed when
`MATERNITY_SVC_URL` is set, so a deployment that does not run
maternity-service neither proxies these paths nor lists them. Staff bearer
tokens cross this hop only over https or to loopback.

Several operations depend on maternity decisions and feature flags, so their
availability is conditional rather than uniform. The portal flags each
conditional step and disables it when the service reports that the prerequisite
is missing. Access is decided by maternity-service, which requires
identity-issued `VIEW_PREGNANCY`, `ENROL_PREGNANCY`, `RECORD_ANC_VISIT`, or
`RECORD_LABOUR`.

| Method | Path | Operation |
|---|---|---|
| GET | `/api/v1/maternity/pregnancies` | List pregnancy episodes for a patient |
| POST | `/api/v1/maternity/pregnancies` | Enrol an existing patient in ANC |
| GET | `/api/v1/maternity/pregnancies/{pregnancyId}` | Read pregnancy summary |
| GET | `/api/v1/maternity/pregnancies/{pregnancyId}/visits` | Read ANC visit history |
| POST | `/api/v1/maternity/pregnancies/{pregnancyId}/visits` | Record an ANC visit |
| POST | `/api/v1/maternity/pregnancies/{pregnancyId}/schedule/recalculate` | Recalculate the ANC schedule (blocked until OD-MAT-03 is configured) |
| POST | `/api/v1/maternity/labour-episodes` | Open a labour episode (requires `PARTOGRAPH_ENABLED` and an approved template) |
| POST | `/api/v1/maternity/labour-episodes/{labourEpisodeId}/observations` | Record a partograph observation (same requirement) |
| GET | `/api/v1/maternity/labour-episodes/{labourEpisodeId}/partograph/print` | Render a printable partograph (same requirement) |
| POST | `/api/v1/maternity/pregnancies/{pregnancyId}/delivery` | Record a delivery outcome (requires `DELIVERY_CAPTURE_ENABLED`) |


### M4 — Laboratory

The Laboratory Service is registered in the current Gateway configuration
and included in the unified OpenAPI document. Its implementation-status
document marks the core catalogue, worklist, result-entry, validation, and
printable-report workflows as done. Where Laboratory OpenAPI operations are
marked `x-decision-status: proposed`, the portal displays them as "Needs
confirmation" and lets authorized staff run them for system testing until the
contract is approved. Confirm deployment health and each operation's role
requirements before production use.

| Method | Path | Operation |
|---|---|---|
| GET | `/api/v1/test-catalogue` | Browse the test catalogue |
| POST | `/api/v1/test-catalogue` | Add a catalogue test |
| GET | `/api/v1/test-catalogue/{id}` | Retrieve a catalogue test |
| PUT | `/api/v1/test-catalogue/{id}` | Update a catalogue test |
| PUT | `/api/v1/test-catalogue/{id}/deactivate` | Deactivate a catalogue test |
| GET | `/api/v1/lab-requests` | View the role-filtered laboratory worklist |
| GET | `/api/v1/lab-requests/{id}` | Retrieve a laboratory request |
| PUT | `/api/v1/lab-requests/{id}/status` | Record specimen/request status |
| PUT | `/api/v1/lab-requests/{id}/result` | Enter a result |
| PUT | `/api/v1/lab-requests/{id}/validate` | Validate and release a result |
| GET | `/api/v1/lab-requests/{id}/report` | Retrieve the printable result report |

### M5 — Pharmacy & Inventory

| Method | Path | Operation |
|---|---|---|
| GET | `/api/v1/drugs` | List the formulary |
| POST | `/api/v1/drugs` | Add a drug to the formulary |
| GET | `/api/v1/drugs/categories` | List categories in use |
| GET | `/api/v1/drugs/{id}` | Get one drug |
| PATCH | `/api/v1/drugs/{id}` | Update a drug, low-stock threshold, or active status |
| GET | `/api/v1/inventory` | Current stock per drug |
| POST | `/api/v1/inventory/receive` | Record a stock delivery |
| POST | `/api/v1/inventory/adjust` | Record a correction or write-off |
| GET | `/api/v1/inventory/{drugId}/movements` | Stock history of one drug |
| GET | `/api/v1/prescriptions` | Prescription queue |
| GET | `/api/v1/prescriptions/{id}` | Get one prescription with dispense history |
| POST | `/api/v1/prescriptions/{id}/dispense` | Dispense a prescription |
| POST | `/api/v1/prescriptions/{id}/cancel` | Cancel a pending prescription |

### M6 — Billing & Invoicing

| Method | Path | Operation |
|---|---|---|
| GET | `/api/v1/billing/tariffs` | List active service tariffs |
| POST | `/api/v1/billing/tariffs` | Create a service tariff |
| PATCH | `/api/v1/billing/tariffs/{serviceCode}` | Update or deactivate a service tariff |
| GET | `/api/v1/billing/invoices` | List invoices |
| GET | `/api/v1/billing/invoices/{id}` | Get an itemized invoice |
| POST | `/api/v1/billing/invoices/{id}/items` | Append a tariff item to an unpaid invoice |
| POST | `/api/v1/billing/invoices/{id}/payments` | Record a cashier payment and issue a receipt |

### M7 — Reporting & Analytics

| Method | Path | Operation |
|---|---|---|
| GET | `/api/v1/reports/dashboard` | Role-scoped dashboard |
| GET | `/api/v1/reports/clinical/attendance` | Clinical attendance report |
| GET | `/api/v1/reports/clinical/morbidity` | Clinical morbidity report |
| GET | `/api/v1/reports/financial/revenue` | Financial revenue report |
| GET | `/api/v1/reports/operations/lab-tat` | Laboratory turnaround-time report |
| GET | `/api/v1/reports/operations/pharmacy` | Pharmacy dispensing report |
| GET | `/api/v1/reports/operations/wait-times` | Queue and consultation wait-time report |
| POST | `/api/v1/reports/export` | Export a report |

Clinical attendance and morbidity, pharmacy dispensing, laboratory turnaround,
and report export now have role-gated staff workflows. Report exports are
downloaded as CSV, PDF, or XLSX; the report choices are limited to the caller's
report-view permissions.

### M8 — Notifications & Alerts

| Method | Path | Operation |
|---|---|---|
| GET | `/api/v1/notifications` | List queued and sent notifications with filtering and pagination |

The admin Notifications page covers the list operation. Notification detail,
retry, statistics, and template operations remain marked
`x-implementation-status: proposed` and are excluded from the Gateway's
unified contract; the frontend does not present them as live features.
Notification delivery remains disabled under OD-05: this page does not imply
that SMS or email is being sent.

### M9 — Identity, Access & Audit

| Method | Path | Operation |
|---|---|---|
| POST | `/api/v1/auth/login` | Proposed: log in with username and password |
| POST | `/api/v1/auth/mfa/setup` | Proposed: set up an authenticator app |
| POST | `/api/v1/auth/mfa/verify` | Proposed: finish Admin login with the 6-digit code |
| POST | `/api/v1/auth/refresh` | Proposed: get a new access token with a refresh token |
| POST | `/api/v1/auth/logout` | Proposed: log out and revoke a refresh token |
| POST | `/api/v1/auth/change-password` | Proposed: change your own password |
| GET | `/api/v1/auth/jwks` | Get public keys for verifying access tokens |
| GET | `/api/v1/users` | Proposed: list users |
| POST | `/api/v1/users` | Proposed: create a user |
| GET | `/api/v1/users/{id}` | Proposed: get one user |
| PUT | `/api/v1/users/{id}` | Proposed: change role, name, email, or active status |
| POST | `/api/v1/users/{id}/unlock` | Proposed: unlock a locked account |
| POST | `/api/v1/users/{id}/reset-password` | Proposed: reset a user's password |
| POST | `/api/v1/users/{id}/reset-mfa` | Proposed: clear a user's authenticator |
| GET | `/api/v1/audit-logs` | Proposed: search the audit log |
| GET | `/api/v1/audit-logs/export` | Proposed: export the audit log as CSV |

The Admin workspace uses the user list and individual-user detail/update
operations, invitation resend, and a permission-gated, confirmed password
reset that displays the generated temporary password once. User session
revocation is available in the Security page. MFA reset remains unresolved
and is not exposed. The legacy account-unlock operation only clears deprecated
lock fields; the current user model has no active lock state, so there is no
unlock control. JWKS is machine-facing key discovery, and role switching is
not part of the current permission-aggregated dashboard.

Admin account creation and access editing stay in **People & access**, separate
from the administrator's own profile settings. Creation collects staff details,
profile bundles, optional per-portal permission denials, and an explicit
email/SMS activation choice. If delivery is unavailable, the response's
one-time activation link is shown for secure handoff.

## Current Gateway documentation gaps

This reference intentionally follows `/docs/all.json`. That unified document
does not currently include every backend service or every route described by
the individual service contracts:

- The Synchronization service has no service implementation in this repository,
  so it has no Gateway registration and no operations in the unified document.
- PatientService staff, patient-authentication, and patient-portal paths are
  included in the unified document after the Gateway contract repair. The
  patient-authentication and patient-portal operations have no frontend in the
  current staff-only application scope.
- Maternity / ANC is registered, but only when `MATERNITY_SVC_URL` is set. A
  deployment that does not run maternity-service (for example
  `docker-compose.prod.yml`) neither lists its operations nor proxies to a
  default address.
- The Clinical / EMR internal routes (`/api/v1/internal/*`) are
  service-to-service only and are not exposed through the Gateway.
- Several Identity, Appointment, Laboratory, Clinical, and Maternity operations
  are marked `Proposed`, or are conditional on a maternity feature flag or an
  approved decision. Verify implementation and authorization before the
  frontend uses them in production.

Do not build frontend flows against an operation missing from the unified
OpenAPI document. Generic schema-driven action workflows mark proposed
operations as "Needs confirmation"; specialized pages disclose their
operation-specific decision or feature gates. These operations remain for
system testing until approved; verify backend deployment and approval before
production use. Keep this reference synchronized with `/docs/all.json` when
the Gateway contracts change.

## Staff UI coverage and intentional omissions

### Acceptance inventory (source audit, 2026-12-12)

Counts are based on the ten checked-in service OpenAPI contracts and the
unified Gateway builder. A service operation is one HTTP-method/path entry;
path counts collapse parameter names into path templates. The frontend count
matches those templates against non-test `frontend/src` action and request
references. It is path-level evidence, not proof that every method, actor, or
permission is correct.

| Inventory | Count |
|---|---:|
| Service contracts | 10 |
| Service OpenAPI operations | 178 |
| Unique service path templates | 129 |
| Unique service method/path pairs | 151 |
| Unified Gateway operations | 138 |
| Unique unified Gateway path templates | 117 |
| Public service operations in the Gateway contract | 135 |
| Unique public business API path templates | 114 |
| Public business paths with a frontend action/request reference | 98 |
| Public business paths without a frontend reference | 17 |

The unified Gateway total is 135 service operations plus its three health
operations (`/health`, `/health/live`, `/health/ready`). The service-contract
operations excluded from that unified contract are 27 direct health routes,
nine internal operations, two service documentation routes, and five
proposal-only Notification operations. The 135 published service operations
match implemented Express routes in the contract suite; this is not a runtime
health or domain-approval assertion.

The 16 public business paths without a frontend reference are:

| Classification | Path templates |
|---|---|
| Patient-facing; outside the approved staff-only UI scope (9) | `/api/v1/patient-auth/register`, `/api/v1/patient-auth/login`, `/api/v1/patient-auth/otp/request`, `/api/v1/patient-auth/otp/verify`, `/api/v1/patient-auth/password/reset`, `/api/v1/patient-auth/refresh`, `/api/v1/patient-auth/logout`, `/api/v1/patient-portal/me`, `/api/v1/patient-portal/me/photo` |
| Machine-facing, deprecated, or awaiting Identity decision (4) | `/api/v1/auth/jwks`, `/api/v1/auth/switch-role`, `/api/v1/users/{id}/unlock`, `/api/v1/users/{id}/reset-mfa` |
| Decision- or feature-gated (3) | `/api/v1/schedule-config`, `/api/v1/maternity/pregnancies/{pregnancyId}/schedule/recalculate`, `/api/v1/maternity/labour-episodes/{labourEpisodeId}/partograph/print` |
Actor/permission completeness remains a separate open audit; this inventory
does not classify every attached operation as Admin-only or establish its
authorization policy. The two PatientService workflows are now attached under
the approved scope: Nurse manual batch synchronization and Admin-only patient
deactivation.

The staff portal attaches the following audited operations to permission-gated
workflows:

- Patient detail, photo read/upload, and barcode generation; appointment
  history/no-show; encounter detail, ICD-10 search, and diagnosis add/remove.
- Nurse manual offline-registration batch synchronization and Admin-only
  patient deactivation; neither workflow implements offline capture or grants
  Admin patient-record read access.
- Laboratory request detail/status and test-catalogue detail/deactivation;
  pharmacy categories, drug detail/update, stock adjustment/movements, and
  prescription detail/dispense/cancellation.
- Billing invoice detail/items, payment recording, and tariff management in
  the Cashier workspace.
- Clinical attendance/morbidity, lab turnaround, pharmacy operations, revenue,
  and report exports; Admin user detail/update, invitation resend, confirmed
  password reset (with the operation's proposed status disclosed), and session
  revocation.
- Existing Admin Security and Backup & Recovery pages; existing Maternity
  pregnancy/ANC and conditional labour/delivery workflows.

The following are intentionally not presented as ordinary live staff actions:

- Patient-authentication and patient-portal operations have no frontend here;
  the user approved staff-only scope for this P1.
- Notification detail/retry/statistics/templates are proposal-only and are
  excluded from the Gateway contract. MFA reset remains unresolved; legacy
  account unlock only clears deprecated lock fields. JWKS is machine-facing.
- Live queue streaming is approved under OD-M2-16; the staff queue subscribes to
  authenticated SSE and retains manual refresh fallback. Schedule configuration
  remains decision-gated under OD-M2-15. Management dashboard/wait-time workflows remain inaccessible while
  the Management profile is disabled.
- Maternity schedule recalculation is blocked by OD-MAT-03; printable
  partographs depend on the approved template under OD-MAT-06. Internal,
  backup-recorder, and service-event routes are not ordinary staff workflows.

## Backend capabilities not built yet (unified portal delivery notes)

Verified against the running code and `src/config/services.json` (this list
supersedes earlier drafts):

- **Sync / offline service** — `services/sync-service` has documentation only
  (no `src/`), is not registered in the Gateway, and has no API. PatientService
  does implement an online batch-ingestion endpoint and the Nurse UI exposes a
  manual JSON submission form; there is still no offline capture, device-local
  queue, or Sync Service replay implementation.
- **Appointment operations marked Proposed** — **implemented** in
  `appointment-service` (cancel, reschedule, history, no-show, walk-in,
  call/start/cancel queue entries, schedule-config all have working routes and
  services); only the contract's `Proposed` labels await product confirmation.
- **Roles & permissions** — assigning roles/profiles to users (`PUT /api/v1/users/{id}`)
  and the high-risk grant policy are implemented: any grant of
  privilege-management (`IDENTITY_*`) powers — including creating or promoting an
  administrator — requires the acting administrator to hold
  `IDENTITY_GRANT_HIGH_RISK` (revocable per administrator via `deniedPermissions`),
  else 403 (Scenario F). Custom role/permission-bundle authoring stays out of the
  first implementation per the README's own decision (role assignments only;
  individual grants only where explicitly allowed).
- **Security module** — built: `GET/PUT /api/v1/security/policy`
  (password rules, 2FA enforcement flag, 5–30 min session idle timeout,
  Admin-audited) and `GET/DELETE /api/v1/security/sessions` (+ `/{id}`) for
  session inventory and revocation (own account; any account as Admin).
  Enforcement is live: password checks follow the configured policy, `mfaRequired`
  forces the TOTP challenge/enrolment flow, and idle sessions are closed
  server-side at refresh. Security logs = the audit-log APIs, which already
  existed.
- **Backup & Recovery** — built: `GET /api/v1/backup/status` (last runs, RPO
  posture vs the 60-min target, verification, last restore drill vs the
  120-min RTO), `GET /api/v1/backup/runs` and `GET/POST /api/v1/backup/drills`
  (Admin, audited; RTO outcome derived server-side), plus the backup agent's
  `POST /api/v1/internal/backups` recorder. Backup *execution* itself is
  infrastructure (cron/NAS) and reports its runs here.
- **System Settings** — general settings and integration configuration APIs do
  not exist (System Settings card).
- **Inventory & Supplies beyond pharmacy stock** — pharmacy routes cover
  drugs, inventory and prescriptions only; supplier and purchase-request APIs
  do not exist.
- **Patient self-service frontend** — patient-auth and patient-portal APIs are
  Gateway-published, but this application is the staff frontend. A separate
  patient-facing UI requires a distinct product scope and is not included in
  this P1.

Earlier notes that the Clinical, Maternity and Identity self-service APIs are
missing were **stale documentation, not missing code**: `services.json` already
registers Clinical Service (M3, `/api/v1/encounters`, `/api/v1/icd10`) and
Maternity (M10), and identity-service implements `auth/change-password`,
`auth/logout`, `auth/mfa/setup`, `auth/mfa/verify`, `auth/refresh` (their
`Proposed` labels in the unified contract are metadata that needs
reconciliation, not implementation).
