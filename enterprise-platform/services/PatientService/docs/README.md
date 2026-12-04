# PatientService documentation

This documentation describes the current PatientService implementation. It follows the structure in `../doc.md` and distinguishes implemented behavior from requirements or integrations that remain proposed.

## Contents

- [01 - Product](./01-product/service-overview.md)
  - [Requirements](./01-product/requirements.md)
  - [User stories](./01-product/user-stories.md)
  - [Acceptance criteria](./01-product/acceptance-criteria.md)
  - [Business rules](./01-product/business-rules.md)
  - [Constraints](./01-product/constraints.md)
- [02 - Domain design](./02-domain-design/architecture.md)
  - [Workflows](./02-domain-design/workflows.md)
  - [State machines](./02-domain-design/state-machines.md)
  - [Data model](./02-domain-design/data-model.md)
  - [Database schema](./02-domain-design/database-schema.md)
  - [Data integrity](./02-domain-design/data-integrity.md)
- [03 - Interfaces](./03-interfaces/api.md)
  - [Events](./03-interfaces/events.md)
  - [Integrations](./03-interfaces/integrations.md)
- [04 - Security and quality](./04-security-quality/security-privacy.md)
  - [Validation and errors](./04-security-quality/validation-and-errors.md)
  - [Testing](./04-security-quality/testing.md)
  - [Audit and observability](./04-security-quality/audit-and-observability.md)
- [05 - Operations](./05-operations/configuration.md)
  - [Migrations](./05-operations/migrations.md)
  - [Runbook](./05-operations/runbook.md)
- [06 - Decisions](./06-decisions/open-decisions.md)

## Source of truth

Runtime behavior is implemented under `../src/`, with database changes under `../migrations/` and automated checks under `../tests/`. The source requirements and technical design are retained in `../src/docs/`; service assumptions and unresolved questions are listed in `../ASSUMPTIONS.md` and `../OPEN_DECISIONS.md`. When those sources conflict, confirm intended policy before changing behavior.

## Service snapshot

- Node.js 22+, Express 4, PostgreSQL, and EJS.
- HTTP port defaults to `8002`.
- Staff patient API is mounted at `/api/v1/patients`; patient portal API at `/api/v1`; pages at `/staff/patients` and `/portal`.
- Patient records and portal accounts are separate schemas. Clinical history and SMS delivery are adapter ports, currently backed by stubs.
