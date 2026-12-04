# M4 — Laboratory Management

## Purpose

The Laboratory Management module handles the full lifecycle of laboratory test requests within ClinicCare: from receiving a request raised by a doctor in the Clinical module, through specimen receipt, result entry, authorised validation, and finally result availability back to the clinical team.

## Microservice

**Laboratory Service** — Node.js, on-premises local server.

## Sprint

Sprint 4

## Functional Requirements

| ID | Summary |
|----|---------|
| FR-LAB-01 | Receive laboratory test requests from Clinical module |
| FR-LAB-02 | Record specimen receipt with collection metadata |
| FR-LAB-03 | Enter test results (numerical, categorical, free text, file) |
| FR-LAB-04 | Require authorised validation before clinical release |
| FR-LAB-05 | Generate printable laboratory result report |
| FR-LAB-06 | Manage configurable test catalogue (Admin function) |

## Status Lifecycle

```
REQUESTED → SPECIMEN_RECEIVED → IN_PROGRESS → RESULT_PENDING_VALIDATION → VALIDATED → AVAILABLE
```

Cancellation: `CANCELLED` (reachable from any pre-VALIDATED status).

## Key Business Rule

**SRS-BRL-04** — Lab results SHALL NOT be released to the clinical team until validated by an authorised laboratory user.

## Folder Contents

```
docs/
├── README.md                          ← This file
├── 01-product/
│   ├── service-overview.md            ← Scope, actors, responsibilities
│   ├── requirements.md                ← FR-LAB-01..06 full text
│   ├── user-stories.md                ← Laboratory Staff user stories
│   ├── acceptance-criteria.md         ← Acceptance criteria per FR
│   ├── business-rules.md              ← SRS-BRL-04, SRS-ERR-06
│   └── constraints.md                 ← SRS-CON-*, deployment constraints
├── 02-domain-design/
│   ├── architecture.md                ← Service boundaries, tech stack
│   ├── workflows.md                   ← End-to-end process flows
│   ├── state-machines.md              ← LabRequest status machine
│   ├── data-model.md                  ← ERD, entity definitions
│   ├── database-schema.md             ← PostgreSQL DDL
│   └── data-integrity.md              ← Constraints, referential integrity
├── 03-interfaces/
│   ├── api.md                         ← INT-LAB-01..04 REST endpoints
│   ├── events.md                      ← Consumed and published events
│   └── integrations.md                ← Clinical Svc, Notification Svc, Audit Svc
├── 04-security-quality/
│   ├── security-privacy.md            ← RBAC, PHI, encryption, JWT
│   ├── validation-and-errors.md       ← Input validation, error envelope
│   ├── testing.md                     ← TC-LAB-001..006 + unit/integration/security tests
│   └── audit-and-observability.md     ← Audit log, metrics, health checks
├── 05-operations/
│   ├── configuration.md               ← Env vars, secrets, startup checklist
│   ├── migrations.md                  ← Flyway migration scripts M004-001..003
│   └── runbook.md                     ← Start/stop, incident procedures
└── 06-decisions/
    └── open-decisions.md              ← OD-LAB-001..005
```

## Source

All content extracted from `ClinicCare_SRS_v1.0.docx`, Section 4.4 and cross-references throughout.
