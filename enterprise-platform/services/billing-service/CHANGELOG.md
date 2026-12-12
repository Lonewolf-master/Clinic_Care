# Changelog

All notable changes to Billing Service are documented here.

## [Unreleased]
### Fixed
- Billing migration 001 is no longer packaged into the production PostgreSQL bootstrap or requested by local Compose. The migration remains proposed and must not be applied automatically or manually until formal review and approval; Billing readiness remains unavailable when the schema is absent. This preserves the user-approved migration hold.

- Added a standalone `package-lock.json` so Docker builds install the same dependency versions every time; the Dockerfile now copies it and installs with `npm ci --omit=dev --ignore-scripts` instead of `npm install`. No API, schema or runtime configuration change.
### Security
- Existing `GET /api/v1/billing/tariffs` (`listBillingTariffs`), `POST /api/v1/billing/tariffs` (`createBillingTariff`), `PATCH /api/v1/billing/tariffs/{serviceCode}` (`updateBillingTariff`), `GET /api/v1/billing/invoices` (`listBillingInvoices`), `GET /api/v1/billing/invoices/{id}` (`getBillingInvoice`), `POST /api/v1/billing/invoices/{id}/items` (`appendManualInvoiceItem`), and `POST /api/v1/billing/invoices/{id}/payments` (`recordInvoicePayment`) now apply the requested `BILLING_*` signed action veto before their unchanged role checks. Missing claims default to empty; API shape and invoice policy are unchanged (NFR-SEC-02).
- When present, signed `permissions` must include the same mapped `BILLING_*` action before role checks; absence preserves legacy role-based access.
### Added
- Added a proposed ESM/Express Billing Service with JWT/JWKS verification, role-gated APIs, correlation IDs, bounded invoice/tariff pagination, and liveness/readiness checks.
- Added Admin tariff create/update/deactivate operations with required idempotency keys and append-only before/after audit records; tariff names and prices are snapshotted into invoice lines.
- Added invoice lookup, active tariff listing, idempotent manual tariff-line append, and transactional partial/full payment recording with sequential receipt numbers.
- Added safe printable HTML receipts, XAF integer arithmetic, payment outbox persistence, and an internal idempotent consumer for consultation and laboratory event proposals.
- Added proposed PostgreSQL schema in `migrations/001_billing_core.sql`, canonical OpenAPI contract, focused automated tests, Docker assets, and the structured service documentation library.

### Known limitations
- This implementation is not production-ready. No approved Neon migration execution, platform API-standard/service-catalog integration, Gateway route, event broker adapter/dispatcher, or upstream event payload contract is present.
- Pharmacy event billing is blocked pending tariff/payload approval. Insurance/Corporate settlement, discounts, credit notes, cashier reconciliation, receptionist balance access, patient lookup, and offline payment remain unavailable pending decisions.
- Tariff records require an Admin to create them; approved clinic tariffs have not been supplied. Payment outbox rows are persisted but not delivered to downstream services.
- Receipt output is HTML only; signed/tamper-evident receipts, PDF/A4/localized templates, and production printer verification are not implemented.
