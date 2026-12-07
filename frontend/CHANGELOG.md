# Changelog

## [Unreleased]

### Added
- Added bilingual Maternity & ANC screens to the Nurse portal (Triage & maternity) and a new Maternity area in the Doctor portal, calling maternity-service through the Gateway (`/api/v1/maternity/*`) with the signed-in bearer token:
  - **Pregnancy records:** find the patient (registry search or patient ID), list her pregnancies, and open the record with EDD, gravidity/parity, latest risk, ANC schedule and visit history.
  - **Enrol a pregnancy:** LMP with EDD entered or calculated as LMP + 280 days, gravidity, parity, and free-text blood group, rhesus and history (vocabularies pending OD-MAT-01). Eligibility and patient-not-found refusals are shown as such.
  - **Record an ANC visit:** visit number and gestational age prefilled from the history and LMP, the approved observation fields, risk flag with description, and next visit. A visit earlier than the schedule asks for explicit confirmation and a reason before it is resubmitted.
  - **Labour & delivery:** open a labour episode, record partograph observations and the delivery outcome. While maternity-service keeps this capture switched off (`ERR_DECISION_REQUIRED`), the screen says so and saves nothing.
  - Every write sends an `Idempotency-Key`, so a retried submission is not recorded twice.
- Maternity workflows appear only for accounts whose signed permissions hold the matching code (`VIEW_PREGNANCY`, `ENROL_PREGNANCY`, `RECORD_ANC_VISIT`, `RECORD_LABOUR`); direct links without it show "Portal not found". Reception and Admin accounts do not see them. Maternity-service enforces the same codes on every request.
- Added a bilingual patient-record search tab to existing staff workflows. It calls `GET /api/v1/PatientServices` with the implementation's `q`, `page`, and `pageSize` parameters, uses the signed-in bearer token, requires a search term, and displays paginated patient ID, name, and status results.
- Added a bilingual patient-registration tab using `POST /api/v1/PatientServices` and the current implementation's validated fields. It handles validation responses and possible duplicates, allowing selection of an existing record only; proceed-as-new, merge, and link actions are not offered.

### Fixed
- Preserved the original registration submission through duplicate resolution, confirmed existing-record results by HTTP 200 and matching patient ID, treated HTTP 201 as a new record, and surfaced stale-selection conflicts.
- Documented the Gateway rewrite from `/api/v1/PatientServices` to `/api/v1/patients`; patient-auth and patient-portal prefixes remain separate.
- Preserved incoming `X-Forwarded-Proto` in `frontend/nginx.conf` when proxying `/api/`, `/health`, `/api-docs`, and `/docs/` to `api-gateway:8000` behind Caddy (`sslip.io`) or a Cloudflare Tunnel.

## 2026-12-05

### Changed
- Staff account creation now requires a phone number and shows WhatsApp as disabled/pending setup. Email and SMS remain the available invitation channels.

### Added

- Replaced the microservice-first landing page with an illustrated, bilingual
  staff portal chooser and role-oriented work areas for the six baseline
  roles.
- Added contract-backed workflow status: live operations can be opened in
  Developer API tools, proposed operations are disabled, and unregistered
  capabilities are listed as coming soon.
- Added original portal illustrations and semantic green success, yellow
  warning, and red attention states.

### Changed

- Registered Laboratory in the frontend API tools because its service is
  present in the Gateway contract; kept its operations disabled in portals
  because the service OpenAPI marks them proposed pending approval.
- Kept Management and Reception portals visible but disabled pending approval
  of their role and permission profiles.
- Moved the API explorer under Developer API tools and redirected legacy
  `/modules/:moduleId` links.

### Deferred

- Real sign-in, session management, and permission-derived navigation require
  the approved Identity flow; choosing a portal does not grant authorization.
- Clinical / EMR, Maternity / ANC, and Synchronization workflows remain
  unavailable because their operations are not registered in the unified
  Gateway contract.
- Proposed Identity and Appointment operations remain disabled until their
  implementation and authorization are confirmed.
- Detailed clinical forms, cross-service workflows, notifications, and
  offline synchronization require their owning service contracts and
  permission rules.

## 2026-12-04

### Added

- Added a bilingual ClinicCare hub with selectable workspaces for the Gateway-registered modules.
- Added contract-driven module screens with operation search/filtering, request parameter and body editors, response display, and write-request confirmation.
- Added a roadmap for services that are not exposed in the unified Gateway contract.
- Added same-tab access-token handling and support for binary patient photo uploads.

### Fixed

- Pointed the HTML entry page at the TypeScript React application.
- Proxied unified OpenAPI documentation requests through the frontend Nginx gateway.
- Corrected the API origin configuration and aligned it across the client and Docker build.
- Aligned Vite with the installed Vitest peer requirements and restored a reproducible clean install.
