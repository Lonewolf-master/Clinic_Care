# M3 — Clinical Consultation & EMR

> **Source:** ClinicCare_SRS_v1.0 — §4.3, §8.4, §8.5, Appendix INT-CLN, BRL, TC-CLN  
> **Service name:** Clinical/EMR Service  
> **Runtime:** Node.js ≥ 18 LTS  
> **Deployment:** On-premises only (SRS-CON-01)

---

## Purpose

The Clinical/EMR Service is the core clinical record keeper for ClinicCare. It manages the full lifecycle of a patient encounter: creating the encounter, capturing SOAP notes and vital signs, linking prescriptions and lab requests, recording diagnoses using ICD-10 codes, and finalising the encounter to produce a locked, auditable clinical record.

---

## Folder Structure

```
docs/m3-clinical-consultation/
├── README.md                          ← this file
├── 01-product/
│   ├── service-overview.md            ← scope, actors, key capabilities
│   ├── requirements.md                ← FR-CLN-01..09 from SRS §4.3
│   ├── user-stories.md                ← one story per requirement
│   ├── acceptance-criteria.md         ← testable ACs per story
│   ├── business-rules.md              ← SRS-BRL-02, SRS-BRL-03
│   └── constraints.md                 ← SRS-CON-xx, NFR, SRS-INT-xx
├── 02-domain-design/
│   ├── architecture.md                ← service boundaries, tech stack
│   ├── workflows.md                   ← encounter lifecycle narration
│   ├── state-machines.md              ← encounter status FSM
│   ├── data-model.md                  ← entities, relationships, fields
│   ├── database-schema.md             ← PostgreSQL DDL (clinical_db)
│   └── data-integrity.md              ← constraints, immutability rules
├── 03-interfaces/
│   ├── api.md                         ← INT-CLN-01..04 REST endpoints
│   ├── events.md                      ← domain events published/consumed
│   └── integrations.md                ← cross-service integration map
├── 04-security-quality/
│   ├── security-privacy.md            ← RBAC, PHI encryption, audit
│   ├── validation-and-errors.md       ← validation rules, error codes
│   ├── testing.md                     ← TC-CLN-001..009 test cases
│   └── audit-and-observability.md     ← audit events, logging, metrics
├── 05-operations/
│   ├── configuration.md               ← environment variables
│   ├── migrations.md                  ← Flyway DDL scripts
│   └── runbook.md                     ← operational procedures
└── 06-decisions/
    └── open-decisions.md              ← unresolved design questions
```

---

## Quick Reference

| Item | Value |
|---|---|
| Module ID | M3 |
| Service | Clinical/EMR Service |
| Database | `clinical_db` (PostgreSQL) |
| Key tables | `encounter`, `prescription`, `vital_signs` |
| Encounter statuses | `OPEN` → `FINALIZED` |
| Encounter types | `OPD`, `ANC`, `EMERGENCY`, `FOLLOW_UP`, `PROCEDURE` |
| Prescription statuses | `PENDING`, `DISPENSED`, `PARTIALLY_DISPENSED`, `CANCELLED` |
| Primary RBAC roles | `DOCTOR`, `NURSE`, `ADMIN` |
| Offline support | SOAP entry, vitals, prescriptions, lab requests (full offline) |
| Test coverage target | ≥ 80% unit-test line coverage (SRS-VER-01) |
| API response target | ≤ 2 s under 20 concurrent users (NFR-PERF-01) |

---

## Functional Requirements Summary

| ID | Title |
|---|---|
| FR-CLN-01 | Create Encounter |
| FR-CLN-02 | SOAP Note Entry |
| FR-CLN-03 | ICD-10 Diagnosis Recording |
| FR-CLN-04 | Vital Signs Recording |
| FR-CLN-05 | Prescription Creation |
| FR-CLN-06 | Lab Test Request |
| FR-CLN-07 | Referral Recording |
| FR-CLN-08 | Lab Result Visibility |
| FR-CLN-09 | Encounter Finalisation |
