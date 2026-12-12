# ClinicCare Follow-up Task List

This task list converts the repository audit into actionable work. It is ordered by operational priority.

## P0: Restore the local platform

- [x] Create `enterprise-platform/.env` from `.env.example`; the file is ignored by Git and has restrictive local permissions.
- [x] Set `IDENTITY_INVITATION_BASE_URL=http://localhost:8080/` (also set the legacy `INVITATION_BASE_URL` entry).
- [x] Supply required local Compose values using generated local-only secrets, including `INTERNAL_SERVICE_TOKEN`, `INTERNAL_EVENT_TOKEN`, Identity RS256 keys, PatientService token/OTP keys, and Clinical/Laboratory PHI-encryption keys. Secret values are stored only in the ignored `.env`.
- [x] Configure Appointment Service to use Identity's JWKS endpoint in Compose; host-run development uses the JWKS setting from `.env.example`.
- [x] Validate required local Compose configuration with `docker compose config --quiet`.
- [x] Start the ClinicCare backend, API Gateway, PostgreSQL, and frontend containers.
- [x] Resolve the port-8080 conflict: `wave-web-1` had exited before ClinicCare's frontend started; ClinicCare now serves port 8080.
- [x] Verify that the frontend at `127.0.0.1:8080` serves ClinicCare and proxies `/health` to the gateway.
- [ ] Confirm every ClinicCare service is ready. **Blocked:** Billing `/health/ready` returns 500 because its initial schema is marked proposed/unapproved; per user decision, do not apply it pending review.
- [x] Run HTTP health probes and record results: Gateway, frontend proxy, PostgreSQL, Identity, Patient, Appointment, Clinical, Laboratory, Pharmacy, Reporting, Notification, and Maternity return 200; Billing returns 500.
- [x] Capture and inspect startup/readiness logs for Identity, Gateway, Maternity, and Billing. Identity's initial HTTP/production config mismatch was corrected; Billing's unresolved schema requirement remains.
- [x] Verify the API Gateway responds at `127.0.0.1:8000/health`.
- [x] Verify the frontend responds at `127.0.0.1:8080/`.
- [ ] Set `BOOTSTRAP_ADMIN_USERNAME` and `BOOTSTRAP_ADMIN_PASSWORD` in the ignored local `.env` if interactive administrator login is required; no admin account currently exists.

### Local Billing schema gate

- [ ] **Blocked pending formal review:** approve/replace the proposed `billing-service/migrations/001_billing_core.sql`, add a controlled migration process, then validate Billing readiness. User decision: do not apply the proposed schema to the local database before review.

## P0: Re-establish database-backed validation

- [x] Start PostgreSQL at `localhost:5433`; test database is reachable in the local Compose stack.
- [x] Install the documented embedded PostgreSQL fallback dependency with `npm ci` in `enterprise-platform`; verified `embedded-postgres@16.16.0-beta.19` is installed. The live PostgreSQL was available, so the embedded fallback was not invoked.
- [x] Re-run the complete enterprise workspace test suite: **822 passed, 1 skipped, 0 failed**.
- [x] Re-run database-backed service test suites: Appointment **332/332**, Clinical **59/59**, Identity **122/122**, Laboratory **59/59**, Pharmacy **56/56**, Patient **63/63**, Maternity **47 passed, 1 skipped** in the workspace run.
- [x] Investigate incomplete/failing results: Identity's repeated bcrypt cost-12 MFA test exceeded its 15-second timeout; its bounded per-test timeout is now 30 seconds. Maternity's migration integration test is intentionally skipped unless `MATERNITY_TEST_DATABASE_URL` points to a dedicated database ending in `_test`.
- [x] Record passing/failing counts per service in the repository changelog.
- [x] Verify CI and local test commands use the shared database bootstrap: CI provides PostgreSQL 16 on port 5433; local runs use the same default endpoint and have the embedded fallback.
- [x] Run the Maternity migration integration test against a disposable database named `clinic_care_maternity_validation_test` (1/1 passed); the database was removed after the test.
- [x] Rerun the containerized platform contract tests after the stack is available (2/2 passed).

## P1: Fix incomplete runtime behavior

- [x] Replace Appointment's placeholder event bus with the approved HTTP outbox transport; reject the deferred broker mode.
- [x] Record the approved interim `OD-08` behavior: HTTP transport, no invented Clinical/Reporting consumer mappings, and `UNROUTED` for unsupported topics.
- [x] Define Notification's interim delivery behavior: record accepted events as disabled delivery; send no SMS or email before provider/content/consent approval.
- [x] Replace PatientService production-startup fallbacks: history providers report explicit unavailability, OTP delivery fails closed, and event publishing uses an HTTP outbox.
- [x] Add the `UNROUTED` outbox state through migration 006 so events without consumers are not marked published.
- [x] Inventory the discovered runtime placeholders and keep unresolved items explicitly documented:
  - PatientService `MERGE`/`LINK` remain unavailable under `OPEN(DEC-PAT-06)`.
  - Identity audit PDF export remains unimplemented.
  - Appointment/PatientService events without approved consumers remain `UNROUTED`.
  - Notification dispatch remains disabled under `OD-05`.
  - Proposal-only OpenAPI operations remain labeled proposed and are not promoted to implemented behavior.
- [x] Verify that unimplemented Appointment/Notification OpenAPI operations remain explicitly marked proposed; no proposal was represented as implemented.
- [x] Add focused tests for disabled OTP delivery, explicit history unavailability/error propagation, metadata-only HTTP events, and unrouted outbox handling.
- [x] Validate PatientService (66/66), PatientService migration/outbox integration (6/6 on a disposable `_test` database), Appointment (335/335), Notification (22/22), platform contracts (2/2), Compose configuration, and diff formatting.
- [ ] **Blocked pending stakeholder approval:** choose SMS/email providers, approve templates/content/consent, and configure real Notification delivery (`OD-05` and Notification open decisions).
- [ ] **Blocked pending integration contracts:** approve PatientService, Clinical, and Reporting event consumers/payloads; approve an asynchronous broker if one is needed (`OD-08`).
- [ ] **Blocked pending domain decision:** implement PatientService duplicate merge/link semantics (`OPEN(DEC-PAT-06)`); do not invent merge/link rules.
- [ ] **Follow-up:** implement or explicitly retire Identity audit PDF export; existing code marks it not implemented.

## P1: Repair API Gateway contract correctness

- [x] Establish an automated contract test that compares implemented Express routes, service OpenAPI operations, gateway route prefixes, and rewrite configuration.
- [x] Normalize direct-service and gateway-facing paths before comparing them.
- [x] Add path-by-path checks for every public route prefix declared in `enterprise-platform/gateway/api-gateway/src/config/services.json`.
- [x] Verify that the gateway rewrites PatientService `/api/v1/PatientServices` traffic to `/api/v1/patients`.
- [x] Verify that Appointment, queue, and schedule paths are rewritten consistently.
- [x] Verify that Maternity paths are exposed at `/api/v1/maternity/*` and match the Maternity OpenAPI contract.
- [x] Verify that direct-service-only health, documentation, and internal routes are not accidentally missing or exposed.
- [x] Ensure `/docs/all.json` includes every implemented public service operation exactly once and excludes proposal-only operations.
- [x] Ensure gateway tag and server metadata match the actual gateway URL; `/docs/all.json` uses the same-origin `/` URL.
- [x] Add contract tests that fail when an implemented public route has no OpenAPI operation.
- [x] Add contract tests that fail when an implemented OpenAPI operation has no route or gateway prefix.
- [x] Make the contract test report path-by-path results and a coverage count.
- [x] Resolve contract mismatches: expose Identity security/backup routes, include PatientService portal paths, correct PatientService staff OpenAPI operations, and filter unimplemented Notification proposals.
- [x] Validation: 135 implemented route operations match 135 unique public OpenAPI operations across 10 service contracts; Gateway 17/17, Notification 22/22, container contracts passed, lint and diff checks passed.

## P1: Attach UI workflows to missing public endpoints

The audit's 58 initially unmatched normalized public path forms have been
reconciled against `frontend/src/portals.ts`, the workspace components, and the
Gateway contract. Existing Billing, Maternity, Security, and Backup workflows
were counted where already present. New staff workflows are implemented in
`frontend/src/PatientDetail.tsx`, `frontend/src/ReportExport.tsx`,
`frontend/src/ActionWorkflow.tsx`, `frontend/src/IdentityPortal.tsx`, and the
portal action catalogue. The user approved **staff-only scope**; patient
self-service screens are a separate follow-up, not a missing staff workflow.

- [x] Reconcile the audited endpoint families with the action catalogue and workspace components.
- [x] Patient UI: individual patient detail; permission-gated photo read/upload; user-triggered barcode; preserve existing search, registration, and history workflows.
- [x] PatientService paths previously awaiting scope: Nurse manual JSON batch synchronization via `offlineSync`; Admin-only patient deactivation with a required reason. The Admin permission grants no patient search/read access. The manual sync form does not add offline capture, local storage, or queue/replay.
- [x] Appointment UI: appointment history and no-show actions; dedicated day/week/month calendar and ordered queue views; approved authenticated SSE updates with manual-refresh fallback; Cashier privacy projection; and approved Admin queue/check-in/walk-in access.
- [x] Clinical UI: encounter detail, ICD-10 search, diagnosis add/remove, and encounter actions. Encounter detail includes diagnoses; there is no separate diagnosis-detail operation.
- [x] Laboratory UI: individual request detail/status, test detail/deactivation, and result/report workflows.
- [x] Pharmacy UI: categories, medicine detail/update, stock adjustment, movement history, prescription detail/cancellation, and dispensing.
- [x] Billing UI: invoice detail/items, payment recording, and tariff management were already implemented in the Cashier workspace.
- [x] Identity UI: individual-user detail/update, invitation resend, confirmed password reset, and individual session revocation. JWKS is machine-facing; role switching is not used by the permission-aggregated dashboard.
- [x] Reporting UI: role-gated clinical attendance/morbidity, laboratory turnaround, pharmacy operations, revenue, and report export.
- [x] Classify deliberate absences: MFA reset remains unresolved; account unlock only clears deprecated lock fields; notification detail/retry/stats/templates remain proposal-only; schedule configuration remains decision-gated; management reports remain inaccessible while the Management profile is disabled; internal/service-event routes are not staff workflows.
- [x] Confirm existing Admin Security and Backup monitors cover the relevant admin operations.
- [x] Record that patient-authentication and patient-portal APIs are Gateway-published but patient-facing UI is outside this staff-only P1.
- [x] Use existing authenticated API utilities, OpenAPI schemas, permission gates, write confirmations, and purpose-built typed flows for photo/barcode/report operations.
- [x] Add focused frontend coverage for patient detail, report export, action workflow errors/downloads, portal routing/permissions, Identity user detail/password reset, and both PatientService workflows.
- [x] Validate the new portal-page test and full frontend test suite (92/92 with one worker), lint, and production build; record results in the frontend changelog. The default parallel run hit four 5-second test timeouts; the serial full run passed.
- [x] Follow-up PatientService staff workflow validation: 13/13 focused tests across ActionWorkflow, PortalPages, and IdentityPortal; Identity user/permission tests 29/29; frontend lint and production build passed.
- [x] Synchronize frontend API reference, architecture README, and changelog with the verified staff UI and intentional omissions.
- [x] Improve Admin account creation and access editing: keep the form in People & access, organize profile/permission choices, make activation delivery explicit, and provide secure manual-link handoff when delivery is unavailable.
- [x] Resolve approved Appointment OD-M2-14/16/18 decisions across service authorization, Identity Admin grants, dedicated staff views, OpenAPI, documentation, and regression tests.

## P1: Validate Compose and deployment configuration

**Status: complete** — local and production Compose configuration checks and
deployment preflight are implemented and validated. No production deployment
or container startup was performed as part of this task.

- [x] Add a CI/script check that runs `docker compose config` with complete synthetic values and rejects a missing required production token.
- [x] Isolate production Compose interpolation from empty GitHub secret variables so generated deployment values (including the derived internal service token) are not shadowed.
- [x] Validate the enterprise development Compose file against its checked-in environment template.
- [x] Validate the production Compose file with synthetic values.
- [x] Verify every configured healthcheck targets an implemented route; checks use `/`, `/health`, or `/health/ready` as appropriate.
- [x] Verify Gateway/frontend startup dependencies and health checks.
- [x] Verify that maternity routing requires a configured target and that local HTTP is explicitly permitted only for the isolated development network.
- [x] Confirm production publishes only the edge proxy on ports 80/443; local backend bindings are loopback-only.
- [x] Add a production Compose-render preflight before deployment startup.

**Resolved in P2:** Gateway, PatientService, and Notification now expose `/health/live` and `/health/ready` while preserving `/health`. PatientService readiness checks PostgreSQL; Gateway readiness is process-only and does not claim upstream health; Notification readiness reflects its current in-memory scope. Root and production Compose probes now use `/health/ready`. Runtime health was not re-probed after the configuration change.

## P2: Documentation and traceability

- [x] Update the root README with the local backend Compose command, required variables, ports, frontend command, and the separate root Compose scope.
- [x] Update `enterprise-platform/README.md` with the external/embedded test database behavior and the dedicated PatientService/Maternity `_test` database requirements.
- [x] Reconcile the required liveness/readiness endpoint convention with Gateway, PatientService, and Notification; update OpenAPI and root/production Compose probes.
- [x] Update `frontend/API_REFERENCE.md` with endpoints that have no UI, have a UI, or are service-internal.
- [x] Add the configured Gateway public-prefix, target-variable, and rewrite inventory to `frontend/API_REFERENCE.md`.
- [x] Mark unresolved migration and OpenAPI traceability decisions explicitly in `docs/open-decisions.md`.
- [x] Remove stale root README and Notification OpenAPI claims about Android, offline-first operation, brokers, and active delivery providers.
- [x] Document real, optional, unavailable, and disabled providers/integrations in `enterprise-platform/README.md`.
- [x] Verify OpenAPI structural metadata across 178 operations: operation IDs, tags, summaries, descriptions, response maps, and templated path parameters.
  - [ ] Actor and permission details
  - [ ] Preconditions
  - [ ] Query parameters and request-body coverage against each implemented route
  - [ ] Success and error response completeness beyond the structural response-map check
  - [ ] Requirement or decision traceability (20 non-proposal public business operations lack IDs; source requirements are unavailable)
- [x] Add or update applicable root, platform, frontend, and service changelogs for this P2 work.

## P2: Final acceptance checks

- [ ] All ClinicCare Compose services are running and healthy. **Blocked:** containers are running, but Billing `/health/ready` returns 500; the running Gateway, PatientService, and Notification images return 404 for the newly added liveness/readiness routes. No containers were rebuilt or restarted.
- [x] Frontend and API Gateway are reachable on the documented ports: frontend `/` and Gateway compatibility `/health` return 200 on ports 8080 and 8000. The updated Gateway probes are not present in the running image.
- [x] Database-backed suites pass for all services: workspace 833/833 with no skips on a disposable `TEST_DATABASE_URL`; PatientService migration integration 6/6 on a separate `_test` DB; Maternity migration test passed in the workspace run.
- [x] Contract tests pass for gateway routes and OpenAPI operations (135 implemented route operations match 135 unique public operations).
- [x] Frontend tests pass: 92/92 with `npm test -- --maxWorkers=1`.
- [x] Frontend production build succeeds (Vite reports a chunk-size warning above 500 kB).
- [ ] Every public API endpoint is classified as:
  - [x] UI attached: 97 of 114 unique public business path templates have a frontend action/request reference.
  - [x] UI intentionally absent or gated: 17 path templates have documented scope, machine-facing, deprecated, or decision/feature-gate reasons.
  - [ ] Admin-only
  - [x] Internal-only: nine internal service operations are direct-only and excluded from the Gateway contract.
  - [x] Missing implementation: zero of the 135 published service operations lack a matching Express route; five proposal-only Notification operations are excluded.
  - [x] PatientService scope decision: both previously unmatched paths now have the approved Nurse-sync and Admin-deactivation workflows.
- [ ] Re-run the audit and record exact totals for:
  - [x] Microservices: 10 service contracts.
  - [x] API operations: 178 service OpenAPI operations.
  - [x] Unique API paths: 129 service path templates (151 unique method/path pairs).
  - [x] Gateway contract paths: 138 operations across 117 unique path templates (135 service operations plus three Gateway health operations).
  - [x] UI-attached paths: 97 of 114 unique public business path templates.
  - [x] UI-missing paths: 17 of 114; all 17 have documented scope, machine-facing, deprecated, or decision/feature-gate reasons.

## Outstanding tasks (consolidated)

The items below mirror every unchecked task in the sections above so the remaining work is easy to find at the end of this file. Keep each mirrored item synchronized with its original entry when its status changes.

### P0: Local platform and Billing

- [ ] Confirm every ClinicCare service is ready. **Blocked:** Billing `/health/ready` returns 500 because its initial schema is marked proposed/unapproved; do not apply it pending review.
- [ ] Set `BOOTSTRAP_ADMIN_USERNAME` and `BOOTSTRAP_ADMIN_PASSWORD` in the ignored local `.env` if interactive administrator login is required; no admin account currently exists.
- [ ] **Blocked pending formal review:** approve or replace `billing-service/migrations/001_billing_core.sql`, add a controlled migration process, then validate Billing readiness. Do not apply the proposed schema to the local database before review.

### P1: Runtime follow-ups

- [ ] **Blocked pending stakeholder approval:** choose SMS/email providers, approve templates/content/consent, and configure real Notification delivery (`OD-05` and Notification open decisions).
- [ ] **Blocked pending integration contracts:** approve PatientService, Clinical, and Reporting event consumers/payloads; approve an asynchronous broker if one is needed (`OD-08`).
- [ ] **Blocked pending domain decision:** implement PatientService duplicate merge/link semantics (`OPEN(DEC-PAT-06)`); do not invent merge/link rules.
- [ ] Implement or explicitly retire Identity audit PDF export; existing code marks it not implemented.

### P2: Documentation and acceptance

- [ ] Complete OpenAPI actor and permission details.
- [ ] Document OpenAPI preconditions.
- [ ] Verify query parameters and request-body coverage against each implemented route.
- [ ] Complete success and error response documentation beyond the structural response-map check.
- [ ] Resolve requirement or decision traceability for 20 non-proposal public business operations lacking IDs; authoritative source requirements are unavailable.
- [ ] Get all ClinicCare Compose services running and healthy. **Blocked:** Billing readiness returns 500, and the running Gateway, PatientService, and Notification images return 404 for the newly added liveness/readiness routes; no containers were rebuilt or restarted.
- [ ] Finish the endpoint classification checklist; only the Admin-only subcategory remains incomplete.
- [ ] Classify the remaining Admin-only endpoints.
- [ ] Re-run the audit and confirm exact totals: 10 service contracts; 178 service OpenAPI operations; 129 service path templates (151 method/path pairs); 138 Gateway operations across 117 path templates; and UI references for 97/114 public business path templates, with 17 documented absences.
