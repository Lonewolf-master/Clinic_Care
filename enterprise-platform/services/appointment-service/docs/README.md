# ClinicCare Module M2 — Appointment & Queue Management (`appointment-svc`)

**Facility:** Santé Plus Polyclinic, Bamenda, Cameroon  
**Module:** M2 — Appointment & Queue Management  
**Owning Microservice:** `appointment-svc`  
**Database Schema:** `appointment_svc` (PostgreSQL — shared instance, private schema)  
**Target Delivery:** Planned Sprint 3 (per SRS) within 6-month / 8-sprint ClinicCare program  

---

## Purpose of This `docs/` Plan

This documentation tree synthesizes **both** source specifications in this workspace into one structured, agent-ready build plan covering **backend (`appointment-svc`), database (`appointment_svc`), frontend (web + 10-inch Android tablet + offline cache), Docker, and QA**:

1. **`CC-M2-SPEC-v1.0`** (`ClinicCare_M2_Appointment_Queue_Spec.docx`) — Developer Module Specification extracted from `CC-SRS-v1.0` (concrete REST payloads, error codes, PostgreSQL columns, French status labels, `TC-APT-*` test cases, `BR-APT-01..10`, `OD-01/05/08/09`).
2. **`CC-M2-CONS-v1.1`** (`ClinicCare_Appointment_Queue_Module_Consolidated_v1.1.docx`) — Consolidated Requirements Specification uniting `CC-FRS-v1.0` and `CC-SRS-v1.0` (`CMP-APT-001..013`, `US-APT-01..13`, `PB-APT-001..018`, `UC-APT-01/02`, `AppointmentHistory`, rescheduling, queue `CALLED` state, 24h reminders, and `OD-M2-01..18`).

> **Note on Identifier Naming Across Both Source Docs:**  
> Both the FRS and SRS reuse `FR-APT-01..07` and `BR-APT-01..05` for different items. Throughout `docs/`, source references are always qualified (`FRS FR-APT-xx`, `SRS FR-APT-xx`, `SPEC BR-APT-xx`, `CONS BR-APT-xx`), and **`CMP-APT-001..013`** serves as the unified functional requirement baseline.

---

## How an Agent Should Execute This Plan

Follow this strict build sequence with test verification at every phase (see [`04-security-quality/testing.md`](./04-security-quality/testing.md) for exact gates):

1. **Read Product & Decisions First:**
   - [`01-product/service-overview.md`](./01-product/service-overview.md) & [`06-decisions/open-decisions.md`](./06-decisions/open-decisions.md)
   - Inspect the target monorepo (`enterprise-platform/services/`, `enterprise-platform/gateway/`, `enterprise-platform/docker-compose.yml`, `.github/workflows/`) to align with existing tech stack, gateway routing, and JWT claims.
   - **Never silently guess `[BLOCKED]` or unresolved `OD-M2-*` / `OD-*` policies.** Implement behind explicit configuration flags or interfaces and surface unresolved choices before locking production behavior.
2. **Design & Database Layer:**
   - [`02-domain-design/architecture.md`](./02-domain-design/architecture.md)
   - [`02-domain-design/data-model.md`](./02-domain-design/data-model.md)
   - [`02-domain-design/database-schema.md`](./02-domain-design/database-schema.md)
   - [`02-domain-design/state-machines.md`](./02-domain-design/state-machines.md)
   - [`02-domain-design/data-integrity.md`](./02-domain-design/data-integrity.md)
   - [`05-operations/migrations.md`](./05-operations/migrations.md)
3. **Backend API, Events & Cross-Cutting Rules:**
   - [`03-interfaces/api.md`](./03-interfaces/api.md)
   - [`03-interfaces/events.md`](./03-interfaces/events.md)
   - [`03-interfaces/integrations.md`](./03-interfaces/integrations.md)
   - [`04-security-quality/security-privacy.md`](./04-security-quality/security-privacy.md)
   - [`04-security-quality/validation-and-errors.md`](./04-security-quality/validation-and-errors.md)
   - [`04-security-quality/audit-and-observability.md`](./04-security-quality/audit-and-observability.md)
4. **Frontend (Web, 10" Android Tablet, Bilingual EN/FR & Offline):**
   - [`02-domain-design/workflows.md`](./02-domain-design/workflows.md)
   - [`01-product/user-stories.md`](./01-product/user-stories.md)
   - [`01-product/constraints.md`](./01-product/constraints.md)
5. **Operations, Testing & Acceptance Gates:**
   - [`04-security-quality/testing.md`](./04-security-quality/testing.md)
   - [`05-operations/configuration.md`](./05-operations/configuration.md)
   - [`05-operations/runbook.md`](./05-operations/runbook.md)

---

## Directory Map

| Folder | Contents |
|---|---|
| `01-product/` | Service scope, actors, unified requirements (`CMP-APT`), user stories (`US-APT`), acceptance criteria, business rules, and NFR/project constraints |
| `02-domain-design/` | Microservice architecture, E2E workflows & use cases, appointment/queue state machines, logical data dictionary, PostgreSQL physical schema, and concurrency/integrity rules |
| `03-interfaces/` | REST endpoints (`INT-APT-01..10` + FRS routes), domain events (`appointment.*`, `queue.*`, `encounter.finalised`), and external service contracts |
| `04-security-quality/` | RBAC matrix, PII/PHI minimization, input validation & error catalog, test plan (`TC-APT-*`, `PB-APT-*` DoD), and audit/logging/metrics |
| `05-operations/` | Environment & clinic schedule configuration, Flyway/SQL/ORM migration strategy for `appointment_svc`, and Docker/LAN deployment runbook |
| `06-decisions/` | Master register of `OD-01/05/08/09`, `OD-M2-01..18`, `[PROPOSED]` items, and FRS-vs-SRS reconciliation items |
