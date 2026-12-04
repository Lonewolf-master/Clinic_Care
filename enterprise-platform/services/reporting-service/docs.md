# Reporting Service implementation summary

## Delivered

Replaced the `microservice.sh` sample in-memory CRUD scaffold with a proposed Reporting & Analytics microservice under `enterprise-platform/services/reporting-service/`. It uses ESM/Express MVC, a dedicated PostgreSQL read-model repository, authenticated role-based API access, bounded reporting date ranges, freshness metadata, and OpenAPI/Swagger. Read-only projections are maintained by broker-neutral idempotent event-handler methods; there is no direct access to source service databases.

Implemented report capabilities:

- Role-shaped dashboard metrics/trends (including top ICD-10 diagnoses for clinical roles) for Admin, Doctor, Lab, and Pharmacist from available projections.
- Date-filtered clinical attendance and demographic aggregates; new/returning patient distinction is unavailable without an approved deduplication key.
- Date-filtered clinical morbidity/ICD-10 cohort aggregation for Admin/Doctor.
- Financial collected-payment totals by method for Admin, with billed/discount/receivable/departmental coverage explicitly marked unavailable.
- Laboratory test throughput and mean/median turnaround from specimen receipt to validation for Admin/Lab.
- Admin daily average/p90 wait and consultation-duration report from supplied clinical facts.
- Top dispensed medication quantity for Admin/Pharmacist; inventory valuation, low-stock, and near-expiry data are explicitly unavailable without approved snapshot events.
- CSV, PDF, and XLSX report export with EN/FR headings, date/generator metadata, synthetic clinic label configuration, and immutable report-generation/export audit records.
- Idempotent event projection handlers for patient registration, consultation completion, lab validation, medication dispensing, and payment recording. The input field shapes are proposed because producer contracts are absent; no transport calls these handlers.
- PostgreSQL schema proposal, bearer JWT/JWKS auth, health/readiness endpoints, Swagger UI, Docker assets, tests, README, changelog, and required documentation.

## Not delivered / blockers

- Event-broker technology is unresolved (OD-08); there is no broker client, consumer subscription, retry/DLQ, or event ingress route. Source payload contracts and cross-service field semantics are absent.
- Requirement-level real-time freshness, executive active queue length, returning patient deduplication, Billing reconciliation parity, departmental revenue, MINSANTE/DHIS2 official layout, inventory valuation/expiry, audit-service integration, and async export fallback are not verified or fully supported.
- Module 7 OD-12 (MINSANTE template) and OD-13 (doctor-productivity visibility) remain open. OD-12 also exists in Module 6 for separate billing policy; this identifier collision needs the authoritative decision catalog.
- Referenced FRS/SRS originals and repository API/event/service-catalog/documentation standards are absent. Routes, database facts, and event payload shapes are proposals, not approved shared contracts.
- The proposed migration is not applied or tested against PostgreSQL; Gateway wiring, production migration execution, Identity integration, deployment, and Docker build are not verified.

## Verification

Verified:

- `npm --workspace services/reporting-service test` — 11 tests passed, including date bounds, role gates, event idempotency, EN/FR export renderers, formula-safe CSV, and OpenAPI parsing/operation IDs.
- `node --check` — all 16 service source JavaScript files passed.
- Local startup smoke test — liveness, public development Swagger, served OpenAPI route, and unauthenticated report rejection passed on a temporary port.
- Local Markdown link scan — 28 service/root decision documentation files passed.

Not verified / blocked:

- PostgreSQL migration and repository integration tests: `psql` is unavailable and no isolated Reporting database is configured.
- Docker image build: Docker CLI exists, but the Docker Desktop Linux engine is not running.
- `npm audit --workspace=services/reporting-service --omit=dev` reports two moderate findings (ExcelJS 4.4.0 and its transitive UUID dependency); review/remediate before production approval.
- Real JWT/Identity, Gateway, broker/source event contracts, Billing reconciliation, central Audit Service, MINSANTE acceptance, latency/freshness targets, and file-reader/template acceptance are not verified.
- The workspace does not define `check:changelog` or a service lint/build script.

See [docs/README.md](./docs/README.md) for the documentation library and authority order.
