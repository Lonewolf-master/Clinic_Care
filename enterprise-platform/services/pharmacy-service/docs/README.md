# M5 — Pharmacy and Inventory Management

**Module:** M5  
**Responsible Microservice:** Pharmacy Service  
**Sprint:** Sprint 5  
**Source:** ClinicCare SRS v1.0  
**Status:** Specification — ready for implementation

---

## Purpose

This folder contains the complete specification an agent (or developer team) needs to build Module M5 — Pharmacy and Inventory Management — of the ClinicCare polyclinic management system. All content is extracted directly from the ClinicCare SRS v1.0.

The Pharmacy Service is responsible for:
- Receiving and displaying prescriptions created by the Clinical module
- Dispensing medications against prescriptions (full or partial)
- Maintaining a real-time drug inventory with stock-movement audit trail
- Enforcing the zero-stock dispensing prevention hard rule (SRS-BRL-05)
- Managing a configurable drug catalogue (formulary)
- Issuing low-stock in-app alerts to Pharmacy and Admin roles

---

## Folder Structure

```
m5-pharmacy-inventory/
├── README.md                           ← This file
├── 01-product/
│   ├── service-overview.md             ← Module summary, sprint, actor, scope
│   ├── requirements.md                 ← FR-PHA-01..06 (SHALL statements)
│   ├── user-stories.md                 ← Pharmacy Staff stories
│   ├── acceptance-criteria.md          ← Gherkin AC per requirement
│   ├── business-rules.md               ← SRS-BRL-05 + related rules
│   └── constraints.md                  ← SRS-CON-xx + NFR constraints
├── 02-domain-design/
│   ├── architecture.md                 ← Pharmacy Service placement in system
│   ├── workflows.md                    ← Dispense & stock-receipt workflows
│   ├── state-machines.md               ← Prescription & stock-movement states
│   ├── data-model.md                   ← Entities & relationships
│   ├── database-schema.md              ← PostgreSQL DDL
│   └── data-integrity.md               ← Constraints, FK rules, audit fields
├── 03-interfaces/
│   ├── api.md                          ← INT-PHA-01..03 + extra CRUD endpoints
│   ├── events.md                       ← prescription.created event
│   └── integrations.md                 ← Upstream/downstream service map
├── 04-security-quality/
│   ├── security-privacy.md             ← RBAC, PHI rules, audit
│   ├── validation-and-errors.md        ← Input rules, error codes
│   ├── testing.md                      ← Unit, API, integration, security tests
│   └── audit-and-observability.md      ← Audit events, metrics, tracing
├── 05-operations/
│   ├── configuration.md                ← Env vars, feature flags
│   ├── migrations.md                   ← Flyway M005-001..003
│   └── runbook.md                      ← Operational procedures
└── 06-decisions/
    └── open-decisions.md               ← Open decisions affecting M5
```

---

## Key Requirements at a Glance

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-PHA-01 | Receive & display prescriptions from Clinical module | SHALL |
| FR-PHA-02 | Dispense medications; support partial dispensing | SHALL |
| FR-PHA-03 | Maintain real-time drug inventory with movement audit trail | SHALL |
| FR-PHA-04 | Low-stock alert at configurable threshold per drug | SHALL |
| FR-PHA-05 | Prevent zero-stock dispensing (SRS-BRL-05) | SHALL |
| FR-PHA-06 | Configurable drug catalogue (formulary) | SHALL |

---

## Critical Business Rule

> **SRS-BRL-05 — No dispensing with zero stock**  
> Pharmacy SHALL NOT dispense a drug with zero stock quantity.  
> Partial dispensing is permitted when stock > 0.  
> Violation attempt → HTTP 422 ERR_BUSINESS_RULE with drug name and current stock.

---

## Related Modules

| Module | Relationship |
|--------|-------------|
| M3 — Clinical | Sends `prescription.created` event → Pharmacy Service |
| M6 — Billing | Receives dispensed drug line items for invoice generation |
| M10 — Sync | Syncs prescription queue and drug catalogue to Android tablet |

---

## Definition of Done (Sprint 5)

- [ ] All 6 FR-PHA requirements implemented and passing
- [ ] SRS-BRL-05 enforced with correct HTTP 422 response
- [ ] Flyway migrations M005-001, M005-002, M005-003 applied cleanly
- [ ] `prescription.created` event consumer registered and idempotent
- [ ] 80% unit test line coverage on Pharmacy Service (SRS-VER-01)
- [ ] API contract tests for INT-PHA-01, INT-PHA-02, INT-PHA-03
- [ ] Drug catalogue accessible offline on Android tablet
- [ ] Security: RBAC enforcement — Pharmacy role only; Admin for catalogue
- [ ] Low-stock alert observable in audit log
