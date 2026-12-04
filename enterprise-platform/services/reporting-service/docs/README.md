# Reporting Service documentation

## Authority and status

1. `enterprise-platform/AGENTS.md` governs backend boundaries, source traceability, security, database, API, testing, documentation, and changelogs.
2. Approved ClinicCare FRS/SRS originals, root service/event/API standards, and recorded Product Owner/Architect decisions are authoritative, but they are absent from this checkout.
3. The supplied [Module 7 specification](../../../../module-docs/module_7_reporting_analytics_dashboards_specification.md) is the only reporting feature source. It contains proposals, unapproved event inputs, and explicit open decisions. Preserve FRS/SRS labels; repeated identifiers belong to separate baselines.
4. The code and [OpenAPI contract](../openapi/openapi.yaml) describe a partial implementation proposal; they do not approve shared event contracts, exports, or regulatory formats.
5. Shared gaps and Module 7 decisions are recorded in [root open decisions](../../../../docs/open-decisions.md). Reporting OD-12 collides with a different Module 6 OD-12 and must be reconciled in the authoritative decision catalog.

## Reading map

- Product: [overview](./01-product/service-overview.md), [requirements](./01-product/requirements.md), [stories](./01-product/user-stories.md), [acceptance](./01-product/acceptance-criteria.md), [business rules](./01-product/business-rules.md), [constraints](./01-product/constraints.md)
- Domain: [architecture](./02-domain-design/architecture.md), [workflows](./02-domain-design/workflows.md), [state machines](./02-domain-design/state-machines.md), [logical model](./02-domain-design/data-model.md), [physical schema](./02-domain-design/database-schema.md), [integrity](./02-domain-design/data-integrity.md)
- Interfaces: [API](./03-interfaces/api.md), [events](./03-interfaces/events.md), [integrations](./03-interfaces/integrations.md)
- Quality: [security/privacy](./04-security-quality/security-privacy.md), [validation/errors](./04-security-quality/validation-and-errors.md), [testing](./04-security-quality/testing.md), [audit/observability](./04-security-quality/audit-and-observability.md)
- Operations: [configuration](./05-operations/configuration.md), [migrations](./05-operations/migrations.md), [runbook](./05-operations/runbook.md)
- Decisions: [service decisions](./06-decisions/open-decisions.md)

For code tasks, read the backend AGENTS instructions, this authority map, the applicable product/domain/security/interface/operations documents, and the source spec before editing. Update relevant docs, OpenAPI, and this service's `[Unreleased]` changelog in the same change.
