# Changelog

All notable changes to Reporting Service are documented here.

## [Unreleased]
### Fixed
- Added a standalone `package-lock.json` so Docker builds install the same dependency versions every time; the Dockerfile now copies it and installs with `npm ci --omit=dev --ignore-scripts` instead of `npm install`. No API, schema or runtime configuration change.
### Security
- Documented that required `JWT_AUDIENCE` must match IdentityService `ACCESS_TOKEN_AUDIENCE` (`cliniccare-staff-apis` by default); tokens without the matching audience are rejected.
- Existing `GET /api/v1/reports/dashboard` (`getRoleScopedDashboard`), `/clinical/attendance` (`getClinicalAttendance`), `/clinical/morbidity` (`getClinicalMorbidity`), `/financial/revenue` (`getFinancialRevenue`), `/operations/lab-tat` (`getLaboratoryTat`), `/operations/pharmacy` (`getPharmacyDispensing`), `/operations/wait-times` (`getQueueAndConsultationWaitTimes`), and `POST /api/v1/reports/export` (`exportReport`) now veto matching `REPORT_*` signed action codes before unchanged role checks. Missing claims default to empty; role mappings and report data scopes are unchanged (NFR-SEC-02).
- When present, signed `permissions` must include the same mapped `REPORT_*` action before role checks; absence preserves legacy role-based access.
### Added
- Replaced the generated in-memory CRUD scaffold with a proposed ESM/Express read-only Reporting Service and Reporting-owned PostgreSQL projections. Traces: FRS FR-RPT-01–10, SRS FR-RPT-01–07, BR-RPT-01–05, SRS-BRL-09.
- Added `GET /api/v1/reports/dashboard` (`getRoleScopedDashboard`), `GET /api/v1/reports/clinical/attendance` (`getClinicalAttendance`), `GET /api/v1/reports/clinical/morbidity` (`getClinicalMorbidity`), `GET /api/v1/reports/financial/revenue` (`getFinancialRevenue`), `GET /api/v1/reports/operations/lab-tat` (`getLaboratoryTat`), `GET /api/v1/reports/operations/pharmacy` (`getPharmacyDispensing`), and `GET /api/v1/reports/operations/wait-times` (`getQueueAndConsultationWaitTimes`).
- Added `POST /api/v1/reports/export` (`exportReport`) for bounded EN/FR CSV/PDF/XLSX output and immutable local generation/export audit rows. Export traces: FRS FR-RPT-09/10, SRS FR-RPT-06/07, BR-RPT-05, TC-RPT-004.
- Added broker-neutral idempotent handlers for the five named Module 7 events; their strict payload shapes are proposals only and no producer/broker transport is wired.
- Added `migrations/001_reporting_read_model.sql` for the event inbox, minimized daily facts, and immutable generation/export audit tables. Migration is not applied; no deployment migration runner is included.
- Added OpenAPI 3.0.3, JWT/JWKS verification, PostgreSQL TLS configuration, liveness/readiness, Swagger UI, Docker assets, automated tests, and the structured service documentation library.
- Runtime dependencies: Express, `pg`, `jose`, `swagger-ui-express`, YAML, ExcelJS, and PDFKit.

### Known limitations
- Event broker transport and source payload schemas are unresolved; event handlers are not connected to producers. Revenue excludes billed/discount/outstanding and department allocation; pharmacy valuation/low-stock/near-expiry facts, active queue length, and departmental wait-time attribution are unavailable.
- MINSANTE/DHIS2 template details (Module 7 OD-12) and doctor-productivity visibility (OD-13) remain open. No Gateway wiring, production migration, rate limiting, or real Identity/source-service integration is included.
- `npm audit --workspace=services/reporting-service --omit=dev` reports a moderate transitive UUID advisory through ExcelJS 4.4.0; latest published ExcelJS is 4.4.0. Review/remediate before production dependency approval.
