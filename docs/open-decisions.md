# Open platform, billing, reporting, and notification decisions

This file records unresolved issues blocking safe integration or release of Billing, Reporting, and Notification Services. It does not create new requirement IDs or supersede an approved clinic decision.

## Production EC2 database and migration ownership

- **Approved 2026-12-11 — Billing migration hold:** keep `services/billing-service/migrations/001_billing_core.sql` proposed and do not apply it automatically in development or production until formal review and approval. The production PostgreSQL bootstrap no longer invokes or packages this migration. This does not approve any manual application.
- **Approved 2026-12-11 — Reporting migration behavior:** the current Reporting migration path is approved, including the disposable local Compose database and the configured production bootstrap/migrator behavior. The current production configuration targets the shared `clinic_care` database; this approval does not establish long-term database ownership or prove production deployment readiness.
- **Still unresolved:** confirm whether Reporting's long-term database is shared `clinic_care` or service-owned, and how roles/schemas/migrations are provisioned on EC2's existing persistent PostgreSQL volume. Docker init scripts do not run again for an initialized volume.
- **Current status:** Billing remains unavailable until its migration is separately reviewed and approved. Reporting migration execution is approved as configured, but production runtime and the database ownership decision remain unverified/open.

## Existing decision references

### OD-12 — billing discount, payer, and charge timing

- **Source:** Module 6, BR-BIL-06 / OD-12.
- **Affected source requirements:** FRS FR-BIL-06 and FR-BIL-09; SRS FR-BIL-03 and FR-BIL-06; FRS FR-BIL-01 for charge timing.
- **Decision required:** confirm Cashier discount ceiling and Admin approval flow; approved Insurance/Corporate payer list and co-payment/settlement rules; and whether laboratory/pharmacy charges are posted before service or after validation/dispensing.
- **Current safe behavior:** discounts are unavailable and `INSURANCE_CORPORATE` payment requests are rejected. No payer claims or reconciliation are implied.

### OD-08 — event broker and delivery policy

- **Source:** backend `AGENTS.md`; Module 6 event requirements FRS FR-BIL-01, SRS FR-BIL-01, and SRS FR-BIL-08.
- **Decision required:** broker/transport, ownership and schema registration, event versioning, retry/backoff, ordering, dead-letter handling, authentication, and operational monitoring.
- **Current safe behavior:** internal consultation/laboratory consumer code and transactional outbox proposal only. No transport adapter or dispatcher is configured; events are not delivered.
- **Additional scope gap:** the logical model permits standalone encounter-less billing, while the current internal consumer requires an encounter ID; define an approved invoice-linking rule before enabling walk-in events.

### OD-04 — offline operation

- **Source:** backend `AGENTS.md`; Module 6 Exc-2 and Sync Service dependency.
- **Decision required:** authoritative offline payment and receipt behavior, local storage/protection, provisional IDs, synchronization, deduplication, conflict resolution, and recovery when Neon is unreachable.
- **Current safe behavior:** Billing Service requires PostgreSQL and has no offline payment path or provisional receipt.
- **Specific requirements conflict:** FRS OD-19 makes offline cash recording conditional on Product Owner approval, while SRS-INT-32 says payment transactions are server-only. Offline cash is recorded as in-scope, but local payment persistence, reconciliation, settlement, reversal and audit controls remain unresolved. Do not store a payment transaction locally until the authorized requirements owner resolves the conflict.

## Reporting decisions (Module 7 identifiers as written)

### Module 7 OD-12 — MINSANTE/DHIS2 morbidity template

- **Source:** Module 7 BR-RPT-06 / OD-12; related FRS FR-RPT-03 and SRS FR-RPT-03.
- **Decision required:** confirm official column structure, disease grouping codes, and age/sex stratification with Clinic Director/District Health Service.
- **Current safe behavior:** only a generic aggregated ICD-10 report is proposed; it is not labeled an official MINSANTE submission.

### Module 7 OD-13 — doctor productivity access

- **Source:** Module 7 OD-13; related FRS FR-RPT-10 and SRS FR-RPT-02.
- **Decision required:** confirm whether individual doctor productivity comparisons are visible to Doctors or restricted to Clinic Director/Admin.
- **Current safe behavior:** doctor-level productivity comparison is not exposed.

**Identifier collision:** Module 6 uses OD-12 for Billing discount/payer/charge timing, while Module 7 uses OD-12 for the morbidity template. Keep the module label attached until an authoritative global decision catalog assigns/clarifies identifiers.

### Reporting event, data, and platform contracts

- **Affected source requirements:** FRS FR-RPT-01–10, SRS FR-RPT-01–07, BR-RPT-01–06 / SRS-BRL-09.
- **Decision required:** choose broker and approve producer event schemas, payload minimization, timestamp/clinic-date semantics, ordering/replay/retention, and Audit Service interface. Define Billing events for gross/discount/receivable/departmental parity, Pharmacy inventory snapshots, and Appointment/Queue active-state events.
- **Current safe behavior:** only broker-neutral internal projections exist; no source event is consumed in deployment. Reports mark unavailable dimensions as unavailable, not zero.
- **Operations required:** approve Identity role claim, Gateway route, public health/docs policy, query/freshness/export targets, Reporting database migration/rebuild/recovery, and deployment controls.

## Notification reminder decision

### OD-NOT-02 — appointment and ANC reminder timing

- **Affected source requirements:** FRS `FR-ANC-07`, FRS `FR-APT-10`, and SRS `FR-NOT-03`.
- **Decision required:** reconcile the 24-hour pre-appointment/ANC reminder behavior with the SRS missed-visit reminder traceability within 48 hours, including ownership, trigger precedence, cancel/reschedule invalidation and retry policy.
- **Current safe behavior:** reminder dispatch is disabled until exact timing and content are approved; no reminder behavior is implemented as a confirmed release requirement.

## Notification decisions (Module 8 identifiers as written)

### OD-08 — event broker and delivery policy

- **Source:** backend `AGENTS.md`; Module 8 SRS `FR-NOT-01`.
- **Decision required:** select broker/transport and approve each producer schema, delivery guarantee, retry/dead-letter policy, authentication, and operational monitoring.
- **Current safe behavior:** Notification Service exposes no public event-ingress route and configures no broker. Its strict, broker-neutral event handlers are proposed adapters only.

### Module 8 OD-12 — SMS provider and sender identity

- **Source:** Module 8 BR-NOT-05 / OD-12 and §8.3.
- **Decision required:** select the Cameroon SMS provider, approve its request/response and delivery-callback contracts, register sender ID `SANTEPLUS`, and set the monthly quota/budget.
- **Current safe behavior:** SMS gateway delivery is disabled unless an operator explicitly configures the proposed HTTPS adapter and secret. Provider delivery receipts are not claimed; sent means accepted by the configured adapter, not handset delivery.
- **Identifier collision:** Module 6 and Module 7 also use OD-12 for unrelated Billing and MINSANTE decisions. Keep the module label attached until an authoritative global decision catalog assigns/clarifies identifiers.

### Notification event, identity, consent, and retention contracts

- **Affected source requirements:** FRS `FR-NOT-01`–`FR-NOT-09`; SRS `FR-NOT-01`–`FR-NOT-06`, `SRS-SEC-06`; `BR-NOT-01`–`BR-NOT-04`.
- **Decision required:** approve upstream event payloads and producer ownership; define how ordering clinicians and patient contact/consent/language are resolved and how consent changes/cancellations invalidate queued reminders; approve Identity role claims, recipient enumeration, message retention/deletion, delivery callback authentication, and multi-instance realtime fan-out.
- **Current safe behavior:** service-local proposed schemas reject extra event fields, consume no broker data, use role/user-scoped inbox queries, and persist no raw source event. It does not query another service database or claim offline operation.
- **Integration required:** approve Gateway routes, Identity/JWKS, event contracts, database deployment/recovery, and provider credentials/secret rotation before production.

## Missing repository/platform baselines

Backend guidance references root `Agent.md`, `CONTRIBUTING.md`, `docs/api-standards.md`, service catalog, event catalog, and documentation standards, but these files are absent in this checkout. Referenced FRS/SRS originals are also absent; only the supplied consolidated Module 6, Module 7, and Module 8 specifications are available. The project owner should supply or approve the missing authority documents before platform-wide integration.

Several services still label route, role, event, or integration behavior as a proposal. Gateway wiring and migration tooling exist for parts of the platform, but those mechanisms do not approve the underlying domain contracts or establish production readiness. An authoritative Identity/event contract test and source requirement baseline remain unavailable for some integrations.

### OpenAPI actor, precondition, and requirement traceability

- **Completed structural audit:** across 178 operations in the 10 service OpenAPI contracts, all operations have an operation ID, tag, summary, description, and response map; all templated path parameters resolve to documented path parameters. This does not certify that the content matches an authoritative source.
- **Still open:** the endpoint-by-endpoint audit of actor/permission descriptions, preconditions, and requirement IDs is incomplete. Twenty non-proposal public business operations have no requirement traceability IDs, and some operations lack sufficiently explicit actor or precondition details.
- Do not infer missing permissions or invent requirement IDs. Preserve IDs already present in service contracts; reconcile gaps against the authoritative FRS/SRS and approved API standards when supplied.
- The Reporting operations now have summaries, and Gateway, PatientService, and Notification expose explicit liveness/readiness routes. Their health contracts describe actual readiness semantics; health probes do not receive invented business requirement IDs.

### Staff UI path census

- **Current source count (2026-12-12):** 97 of 114 unique public business path templates have a matching non-test frontend action/request reference; 17 do not. See the categorized list in `frontend/API_REFERENCE.md`. This is a path-level static census, not proof of method-level coverage or runtime success.
- **Resolved 2026-12-12:** the user approved staff workflows for both previously unmatched PatientService paths. `/api/v1/PatientServices/offline-registrations` has a Nurse manual JSON batch submission flow using the existing `offlineSync` permission; this does not implement offline capture or a Sync Service queue. `/api/v1/PatientServices/{patientId}/deactivate` has an Admin-only correction workflow. The existing Identity `deactivate` permission is now granted to the ADMIN profile, while patient search/read permissions remain excluded. PatientService still enforces ADMIN role, permission, and a required reason.
- **Contract result:** the unified Gateway contains 135 implemented service operations plus three Gateway health operations. The 135 service operations match 135 implemented Express route operations; internal and direct-only routes and proposal-only Notification operations are excluded from the unified contract.

## Release gate

Do not treat the Billing Service proposal or its migration as production approved until the relevant Product Owner, Architect, Identity, database, and operations decisions are recorded in the authoritative project decision process.
