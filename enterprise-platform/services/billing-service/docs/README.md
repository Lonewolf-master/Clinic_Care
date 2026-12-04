# Billing Service documentation

## Authority and status

1. `enterprise-platform/AGENTS.md` defines backend implementation safeguards and traceability requirements.
2. Approved clinic FRS/SRS baselines and signed Product Owner/Architect decisions are authoritative, but the originals and the repository's API standards/service catalog/event catalog are not present in this checkout.
3. The supplied [Module 6 specification](../../../../module-docs/module_6_billing_invoicing_payments_specification.md) is the only available feature source. It consolidates FRS/SRS identifiers and contains explicit proposals and open decisions; do not treat every listed feature as approved for release.
4. The implemented code and [OpenAPI contract](../openapi/openapi.yaml) describe this partial proposal, not approval of unresolved scope.
5. This documentation describes implemented behavior and names gaps. Root-level gaps and OD-12 are tracked in [the platform open-decision record](../../../../docs/open-decisions.md).

## Reading map

- Product scope: [service overview](./01-product/service-overview.md), [requirements](./01-product/requirements.md), [user stories](./01-product/user-stories.md), [acceptance criteria](./01-product/acceptance-criteria.md), [business rules](./01-product/business-rules.md), [constraints](./01-product/constraints.md)
- Design: [architecture](./02-domain-design/architecture.md), [workflows](./02-domain-design/workflows.md), [state machines](./02-domain-design/state-machines.md), [data model](./02-domain-design/data-model.md), [database schema](./02-domain-design/database-schema.md), [data integrity](./02-domain-design/data-integrity.md)
- Interfaces: [API](./03-interfaces/api.md), [events](./03-interfaces/events.md), [integrations](./03-interfaces/integrations.md)
- Quality: [security and privacy](./04-security-quality/security-privacy.md), [validation and errors](./04-security-quality/validation-and-errors.md), [testing](./04-security-quality/testing.md), [audit and observability](./04-security-quality/audit-and-observability.md)
- Operations: [configuration](./05-operations/configuration.md), [migrations](./05-operations/migrations.md), [runbook](./05-operations/runbook.md)
- Decisions: [service open decisions](./06-decisions/open-decisions.md)

For code changes, first read `AGENTS.md`, this index, and the focused product/design/interface/security/operation documents affected by the change. Update OpenAPI, relevant docs, and `CHANGELOG.md` in the same change.
