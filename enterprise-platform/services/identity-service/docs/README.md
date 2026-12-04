# ClinicCare Module M9 — Identity, Access Management, and Audit (`identity-svc`)

**Source Specification:** `ClinicCare_SRS_v1.0.docx` (`CC-SRS-v1.0`, ISO/IEC/IEEE 29148:2018)  
**Facility:** Santé Plus Polyclinic, Bamenda, Cameroon  
**Module:** M9 — Identity, Access Management, and Audit  
**Owning Microservice:** Identity Service (`identity-svc`)  
**Database Schema:** `identity_svc` (shared relational instance, private schema — DB engine PostgreSQL recommended under `OD-03`)  
**Target Delivery:** Planned Sprint 2 (per SRS §16 / §17)  

---

## Purpose of This `docs/` Plan

This documentation tree extracts **only the essential specifications, contracts, rules, data models, security controls, tests, and open decisions** needed by an engineering agent to build **Module M9 (`identity-svc` + Admin User/Audit UI + Auth flows)** from `CC-SRS-v1.0`.

> **Important Note on `[PROPOSED]`, `[TBD]`, and `[Blocked on OD-xx]` Items:**  
> `CC-SRS-v1.0` marks several parameters as `[PROPOSED]` (e.g., 15-min access / 8-hr refresh tokens, 30-min idle timeout, indefinite lock duration, `≥80%` unit coverage) and blocks `FR-IDN-04` (Admin MFA) on **`OD-02`**. Implement configurable defaults and clean abstractions without hardcoding unapproved policy choices.

---

## Agent Execution Sequence

1. **Product & Open Decisions:** Read [`01-product/service-overview.md`](./01-product/service-overview.md), [`01-product/requirements.md`](./01-product/requirements.md), and [`06-decisions/open-decisions.md`](./06-decisions/open-decisions.md). Inspect the target monorepo (`backend/`, `frontend/`, API Gateway, `.github/workflows/`) first.
2. **Domain & Persistence:** Follow [`02-domain-design/architecture.md`](./02-domain-design/architecture.md), [`02-domain-design/data-model.md`](./02-domain-design/data-model.md), [`02-domain-design/database-schema.md`](./02-domain-design/database-schema.md), [`02-domain-design/state-machines.md`](./02-domain-design/state-machines.md), and [`05-operations/migrations.md`](./05-operations/migrations.md).
3. **APIs, Gateway & Audit Ingestion:** Implement [`03-interfaces/api.md`](./03-interfaces/api.md), [`03-interfaces/events.md`](./03-interfaces/events.md), and [`03-interfaces/integrations.md`](./03-interfaces/integrations.md).
4. **Security, Validation & Testing Gates:** Enforce [`04-security-quality/security-privacy.md`](./04-security-quality/security-privacy.md), [`04-security-quality/validation-and-errors.md`](./04-security-quality/validation-and-errors.md), [`04-security-quality/audit-and-observability.md`](./04-security-quality/audit-and-observability.md), and pass all gates in [`04-security-quality/testing.md`](./04-security-quality/testing.md).
5. **Operations:** Configure [`05-operations/configuration.md`](./05-operations/configuration.md) and [`05-operations/runbook.md`](./05-operations/runbook.md).

---

## Directory Map

| Folder | Contents |
|---|---|
| `01-product/` | M9 scope, 6 RBAC roles, `FR-IDN-01`–`06`, derived user stories, acceptance criteria, business rules (`SRS-BRL-08/09`), and NFR/environment constraints |
| `02-domain-design/` | Identity Service + API Gateway architecture, auth/lockout/MFA/audit workflows, account/token lifecycles, `User` & `AuditLog` models, SQL DDL, and immutability/concurrency rules |
| `03-interfaces/` | `INT-IDN-01`–`03` + derived user/audit/MFA endpoints, audit & user events, and Gateway/downstream service integrations |
| `04-security-quality/` | JWT/bcrypt/TLS/MFA/immutability rules, `SRS-ERR-*` error catalog, `TC-IDN-001`–`006` & `TC-SEC-*` test plan, and 7-year audit & observability |
| `05-operations/` | Env configuration, `identity_svc` migrations, and backup/recovery/runbook procedures |
| `06-decisions/` | `OD-02`, `OD-03`, `OD-05`, `OD-08`, `OD-09`, `OD-10`, and `[PROPOSED]` M9 items |
