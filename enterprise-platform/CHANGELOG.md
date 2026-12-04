# Changelog

All notable platform-wide changes and infrastructure updates will be documented in this file.

## [Unreleased]
### Added
- Added the initial proposed Billing Service with tariff administration, invoice/payment APIs, PostgreSQL schema, OpenAPI contract, automated tests, and service documentation. Integration and deployment remain gated on the open decisions documented at `../docs/open-decisions.md`.
- Added the proposed Reporting & Analytics Service with role-scoped CQRS reports, a Reporting-owned PostgreSQL read model, internal idempotent event projectors, bilingual CSV/PDF/XLSX export, immutable local generation/export audits, and structured documentation. Producer schemas, broker, central Audit Service, migration deployment, and regulatory integrations remain open.

## - 2026-12-04
### Added
- Initialized enterprise-platform monorepo structure.
- Added API Gateway with unified Swagger UI support.
- Added shared logger and event-schema workspaces.
