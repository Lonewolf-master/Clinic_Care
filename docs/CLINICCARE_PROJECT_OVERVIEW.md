# ClinicCare — Project Architecture, Requirements & Open Decisions Overview

**Document Version:** 1.0  
**Date:** 2026-12-06  
**Target Audience:** Engineering Team, System Architects, Product Owners & Stakeholders  
**Target Facility:** Santé Plus Polyclinic (Bamenda, North-West Region, Cameroon)

---

## 1. Executive Summary & Organisational Context

ClinicCare is an enterprise-grade, on-premises clinic management platform designed for Santé Plus Polyclinic in Bamenda, Cameroon. It digitises clinical, administrative, financial, and laboratory operations through an autonomous network of microservices coordinated by a central API Gateway and an event-driven architecture.

### Key Clinic Parameters
- **Facility:** Santé Plus Polyclinic (45-bed capacity, ~180 outpatients/day)
- **Contract Value:** 30M XAF total (12M XAF initial payment disbursed)
- **Go-Live Target:** 6-month timeline for outpatient operational go-live
- **Implementation Vendor:** NovaCode Solutions (~4 core developers)
- **Localization:** 
  - Currency: XAF (Central African CFA franc — exact integer arithmetic, no floating-point calculations)
  - Phone Format: Cameroon E.164 standard (`+237 6XX XXX XXX`)
  - Languages: Bilingual English and French (EN/FR) across all client UI, SMS notifications, printed reports, and billing receipts
  - Clinical Coding: Offline ICD-10 search bundle (minimum 3-character search trigger)
  - Timezone: `Africa/Douala` (UTC+1, no Daylight Saving Time)

---

## 2. Microservices Architecture & Principles

ClinicCare follows a modular microservice architecture. Services operate autonomously, owning their respective database schemas and domain logic, communicating synchronously via REST endpoints and asynchronously via versioned domain events.

```text
                                  ┌─────────────────────────────┐
                                  │      Client Applications    │
                                  │   (Web Portal / Android)    │
                                  └──────────────┬──────────────┘
                                                 │
                                                 ▼
                                  ┌─────────────────────────────┐
                                  │         API Gateway         │
                                  │  Port 8000 · JWT · Routing  │
                                  │  Rate Limit · Unified Docs  │
                                  └──────────────┬──────────────┘
                                                 │
      ┌──────────────────┬───────────────────────┼───────────────────────┬──────────────────┐
      ▼                  ▼                       ▼                       ▼                  ▼
┌───────────┐      ┌───────────┐           ┌───────────┐           ┌───────────┐      ┌───────────┐
│ Patient   │      │Appt/Queue │           │ Clinical  │           │Laboratory │      │ Pharmacy  │
│  (3001)   │      │  (3002)   │           │  (3003)   │           │  (3004)   │      │  (3005)   │
└─────┬─────┘      └─────┬─────┘           └─────┬─────┘           └─────┬─────┘      └─────┬─────┘
      │                  │                       │                       │                  │
      └──────────────────┴───────────────────────┼───────────────────────┴──────────────────┘
                                                 │
                                                 ▼
                                  ┌─────────────────────────────┐
                                  │       Message Broker        │
                                  │      (RabbitMQ / Redis)     │
                                  └─────────────────────────────┘
```

### Core Architecture Principles
1. **Single Entry Point:** All client traffic routes through the API Gateway (port 8000). Direct service access bypasses external routing.
2. **Strict Database Isolation:** Each service owns its database/schema exclusively (`patient_svc`, `appointment_svc`, `clinical_svc`, `laboratory_svc`, `pharmacy_svc`, `billing_svc`, `reporting_svc`, `notification_svc`, `identity_svc`, `sync_svc`). Cross-database queries or foreign keys are strictly prohibited.
3. **MVC Layered Pattern:** Every service follows: `Route -> Middleware/Validator -> Controller -> Application Service -> Repository -> Model/Database`.
4. **Contract-First Development:** Every HTTP endpoint must be documented in `openapi/openapi.yaml` (OpenAPI 3.0.3) before implementation, exposed via Swagger UI (`/docs`), and aggregated by the API Gateway (`/api-docs`).
5. **Traceability & Auditing:** Every request carries an `X-Correlation-ID`. Clinical, financial, and security events emit append-only hash-chained audit trails (SHA-256).

---

## 3. Technology Stack & Infrastructure

| Layer | Technology |
|---|---|
| **Runtime** | Node.js ≥ 18 LTS |
| **Backend Framework** | Express.js (ESM modules) |
| **Database** | Neon PostgreSQL (pooled connections, `sslmode=require`) |
| **Mobile Client** | Android (Offline-first, SQLCipher encrypted local SQLite) |
| **Message Broker** | RabbitMQ / Redis (Event-driven pub/sub architecture) |
| **API Documentation** | OpenAPI 3.0.3 + `swagger-ui-express` (aggregated at Gateway) |
| **Authentication & AuthZ** | RS256 JWT (15-min access token, 8-hr refresh token), Argon2id passwords |
| **Encryption** | AES-256 for PHI at rest, TLS 1.2+ in transit |
| **Containerisation** | Docker, Docker Compose (Dev), Kubernetes (Prod) |
| **Web Server / Edge TLS** | Caddy (`sslip.io` auto-HTTPS), Nginx (Frontend static/proxy) |
| **Observability** | Pino/Winston logging, Prometheus metrics, Grafana, Jaeger tracing |

---

## 4. RBAC Roles & Portal Workspaces

The system defines 7 canonical roles. Access control is enforced at both the API Gateway and receiving services at resource/action levels.

| Role | Primary Workspace | Core Responsibilities & Scope |
|---|---|---|
| **Admin** | Management Portal | User lifecycle, role assignments, system tariffs, audit log exports, break-glass account unlocks |
| **Doctor** | Clinical / EMR | Consultations, SOAP clinical notes, prescriptions, lab test orders, patient referrals, queue processing |
| **Nurse** | Clinical / EMR | Patient triage, vitals recording (BMI auto-calc), queue check-in assistance, specimen collection |
| **Receptionist** | Reception Portal | Patient registration, demographic search, appointment scheduling, queue walk-in management, billing queue |
| **Laboratory** | Laboratory Portal | Test catalogue management, specimen receipt, lab result entry, lab result validation and release |
| **Pharmacist** | Pharmacy Portal | Formulary management, FEFO inventory tracking, stock receipt/adjustments, prescription queue & dispensing |
| **Cashier** | Billing Portal | Service tariff lookup, invoice itemisation, multi-tender payment processing (Cash, MoMo, Orange, Insurance), receipt issuance |

---

## 5. Functional Module Breakdown (Modules 1–11)

### Module 1: Patient Management & Registration (`patient-service`)
- **Requirements:** `FR-PAT-01` through `FR-PAT-10`
- **Master Patient Index (MPI):** Assigns unique `SPC-YYYY-NNNNN` IDs. Offline clients assign provisional `TMP-YYYY-NNNNN` IDs reconciled within 5 minutes of reconnection.
- **Search & Duplicate Screening:** Search response `<500ms`. Trigram/fuzzy duplicate screening on name, DOB, and phone number.
- **Data Lifecycle:** Soft archiving (`ARCHIVED`, `MERGED`). Deletes prohibited. Profile photo support (JPEG, max 250KB).

### Module 2: Appointment & Queue Management (`appointment-service`)
- **Requirements:** `CMP-APT-001` through `CMP-APT-013`
- **Appointment Lifecycle:** Booking, calendar views, rescheduling, cancellation, and no-show recording.
- **Live Queue:** Daily doctor queues, walk-in additions, check-in state transitions (`WAITING` -> `CALLED` -> `IN_CONSULTATION` -> `COMPLETED`). Live update streaming via SSE (`/api/v1/queue/stream`).

### Module 3: Clinical Management & EMR (`clinical-service`)
- **Requirements:** `FR-CLN-01`..`09` & `FR-EMR-01`..`14`
- **Encounter Capture:** SOAP note sections (max 4000 characters per section). Vitals recording with automatic BMI computation.
- **Offline ICD-10:** Local diagnosis lookup (minimum 3-character trigger).
- **Immutability:** Finalized encounters (`FINALIZED`) cannot be updated. Amendments require an explicit unlock workflow with reason auditing.

### Module 4: Laboratory Management (`laboratory-service`)
- **Requirements:** `FR-LAB-01` through `FR-LAB-10`
- **Lifecycle:** `REQUESTED` -> `SPECIMEN_RECEIVED` -> `IN_PROGRESS` -> `RESULT_PENDING_VALIDATION` -> `VALIDATED` -> `AVAILABLE`.
- **Validation Gate:** Lab results must be validated by an authorized lab tech before clinical release to EMR or patient view. Out-of-range values automatically flagged.

### Module 5: Pharmacy & Inventory Management (`pharmacy-service`)
- **Requirements:** `FR-PHM-01` through `FR-PHM-13`
- **Dispensing:** Prescription queue processing, FEFO (First-Expired, First-Out) batch selection, atomic stock decrements.
- **Stock Management:** Formulary catalog, stock receiving, adjustment/write-off logs, low-stock and near-expiry alerts. Automated event dispatch to Billing upon dispensing completion.

### Module 6: Billing, Invoicing & Payments (`billing-service`)
- **Requirements:** `FR-BIL-01` through `FR-BIL-12`
- **Financial Controls:** Multi-tender support (Cash, MTN Mobile Money, Orange Money, Insurance). Sequential receipt generation (`REC-YYYY-NNNNNN`).
- **Immutability:** Paid invoices cannot be edited. Corrections require Admin-issued credit notes. Integer arithmetic used for all XAF currency values.

### Module 7: Reporting & Analytics (`reporting-service`)
- **Requirements:** `FR-RPT-01` through `FR-RPT-10`
- **Architecture:** CQRS read-model store populated via domain event ingestion.
- **Reporting Scope:** MINSANTE / DHIS2 morbidity reports, clinical attendance, financial revenue, lab turnaround times (TAT), pharmacy dispensing, and queue wait times. Supports PDF, CSV, and XLSX export.

### Module 8: Notifications & Alerts (`notification-service`)
- **Requirements:** `FR-NOT-01` through `FR-NOT-09`
- **Delivery Channels:** In-app clinical notifications (<30s latency trigger), bilingual SMS (EN/FR), transactional email invitations (via Brevo).
- **Privacy Standard:** SMS messages must be strictly PHI-free (`BR-NOT-02` / `SRS-SEC-06`).

### Module 9: Identity, Access Control & Audit (`identity-service` & Audit)
- **Requirements:** `FR-ADM-01` through `FR-ADM-12`
- **Auth Architecture:** RS256 JWT key pair (`/api/v1/auth/jwks`) and Argon2id password hashing. Individual accounts are not locked after failed logins; the API Gateway throttles login and MFA verification at 10 requests per client IP per 15-minute window and returns HTTP 429 with `Retry-After` (BR-SEC-06; Identity migration 010 clears legacy lock state).
- **Audit Logging:** Append-only SHA-256 hash-chained audit log tracking all authentication events, administrative actions, and PHI access.

### Module 10: Offline Synchronization & Resilience (`sync-service`)
- **Requirements:** `FR-SYN-01` through `FR-SYN-10`
- **Offline Endurance:** Supports up to 8 hours of offline clinical operation on Android SQLCipher devices.
- **Sync Protocol:** Causal FIFO SyncOutbox, provisional ID (`TMP-*`) to global ID (`SPC-*`) mapping, idempotent processing, and conflict detection (`CONFLICT_PENDING` queue for manual review).

### Module 11: Non-Functional Requirements & Platform Standards
- Enforces cross-cutting performance (PRF), reliability (REL), security (SEC), usability (USA), and maintainability (MNT) targets.
- Standardized REST response envelopes, standardized error payload schemas, and complete requirement-to-test traceability matrices.

---

## 6. Event-Driven Integration (Domain Events)

Domain events decouple microservices. All events use versioned topics and payload validation (`events-schema` workspace package).

| Event Name | Producer | Primary Consumers | Business Function |
|---|---|---|---|
| `patient.registered.v1` | `patient-service` | Clinical, Appointment, Pharmacy, Sync | Broadcasts patient demographic baseline |
| `prescription.created.v1` | `clinical-service` | Pharmacy, Billing | Enqueues prescription for dispensing and billing |
| `labRequest.created.v1` | `clinical-service` | Laboratory, Reporting | Enqueues lab test in laboratory worklist |
| `lab.results.validated.v1` | `laboratory-service` | Clinical, Reporting | Releases validated lab results to EMR |
| `consultation.completed.v1` | `clinical-service` | Billing, Reporting, Sync | Closes encounter, generates invoice draft |
| `patient.merged.v1` | `patient-service` | All Services | Reconciles duplicate MPI records |
| `patient.id.reconciled.v1` | `sync-service` | All Services | Reconciles provisional `TMP-*` IDs to `SPC-*` |
| `medication.dispensed.v1` | `pharmacy-service` | Billing, Reporting, Sync | Confirms medication handoff, updates stock |
| `inventory.alert.triggered.v1`| `pharmacy-service` | Notification, Reporting | Triggers low-stock / expiry notifications |
| `payment.recorded.v1` | `billing-service` | Reporting, Notification | Registers payment posting and receipt creation |
| `sync.conflict.detected.v1` | `sync-service` | Admin / Reporting | Escalates data conflicts for human resolution |

---

## 7. Open Decisions & Critical Blockers Register

The following decisions require explicit Product Owner and Architectural sign-off before implementation can proceed per `AGENTS.md` rules.

### Platform-Wide Blockers (`OD-01` to `OD-13`)

| Decision ID | Area / Topic | Core Conflict / Issue | Status / Impact |
|---|---|---|---|
| **OD-01** | Offline Core Scope | Conflict between cloud-hosted Neon DB and the 8-hour local offline endurance requirement (`M10`). | **CRITICAL BLOCKER** |
| **OD-02** | Data Residency | Cameroon legal/regulatory requirements regarding off-site/cloud patient data hosting. | **BLOCKER** |
| **OD-03** | Database Platform | Selection of Neon PostgreSQL (`ADR-0001`). | ✅ **RESOLVED** |
| **OD-04** | Local Persistence / Failover | Mechanism for fallback when Neon PostgreSQL cloud connection drops during clinic internet outage. | **CRITICAL BLOCKER** |
| **OD-05** | PHI Key Management | Key management and rotation policy for AES-256 encrypted PHI columns across services. | **BLOCKER** |
| **OD-06** | Audit Retention Period | Retention duration for immutable hash-chained audit records to satisfy healthcare regulations. | **BLOCKER** |
| **OD-07** | Break-Glass Access Policy | Criteria, authority, and logging requirements for emergency "break-glass" clinical record overrides. | **BLOCKER** |
| **OD-08** | Event Broker Infrastructure | Technical selection between RabbitMQ and Redis for event stream broker. | **BLOCKER** |
| **OD-09** | Generic Substitution Policy | Pharmacist authority to substitute prescribed brand-name drugs with generic equivalents. | **BLOCKER** |
| **OD-10** | Lab Result Amendments | Approval authority and workflow for amending validated laboratory reports. | **BLOCKER** |
| **OD-11** | ICD-10 & SMS Provider | Pinning specific ICD-10 version edition; selecting local SMS gateway provider for Cameroon. | **BLOCKER** |
| **OD-12** | Billing Discounts & Reports | Setting maximum cashier discount ceilings; signing off MINSANTE MOH report templates. | **BLOCKER** |
| **OD-13** | Doctor Productivity Visibility | Visibility rules for doctor performance metrics and consultation turnaround times in dashboards. | **BLOCKER** |

### Module-Specific Open Decisions (`OD-M2-*`, `OD-CLN-*`, `OD-LAB-*`)

1. **Appointment / Queue (`OD-M2-01`..`18`):** 18 decision points including queue sequence numbering scope, walk-in registration workflow, offline queue writes, SMS trigger conditions, and doctor calendar conflict resolution.
2. **Clinical (`SRS-SEC-04`):** Field-level encryption scope for SOAP text vs. standard database encryption.
3. **Laboratory (`BR-LAB-05`):** Formal sign-off on clinic-specific biological reference ranges.

---

## 8. Deployment & CI/CD Pipeline Setup

### Environment Setup
- **Development:** Orchestrated locally using `docker-compose.yml` and `scripts/run-all.js` (launches API Gateway + 10 microservices concurrently).
- **Production:** EC2 deployment automated via GitHub Actions on push to `main`. Reverse proxying and TLS managed by Caddy using dynamic `sslip.io` domain resolution (e.g., `16.170.211.187.sslip.io`).

### Deployment Safeguards
1. **IPAM Collision Prevention:** Static container IP allocations removed; containers communicate dynamically over `clinic-internal` Docker network.
2. **Host Port Bindings:** Host port bindings removed for internal microservices; internal routing managed through Caddy (`80`/`443`) to Gateway (`8000`) and Frontend (`8080`).
3. **Gateway Service URLs:** Proxy targets in Gateway are specified via `APPOINTMENT_SERVICE_URL`, `IDENTITY_SERVICE_URL`, `PHARMACY_SERVICE_URL`, etc., avoiding internal `localhost` resolution failures. The host-run `enterprise-platform/.env` template prefixes Gateway settings with `GATEWAY_`; `run-all.js` removes that prefix before starting the Gateway.

---

## 9. Developer Guidelines & Definition of Done (per `AGENTS.md`)

Before any feature or code change is marked **Complete**, all mandatory checks must be fulfilled:

1. **Requirements Traceability:** Code, commits, tests, and OpenAPI descriptions must reference source IDs (`FR-*`, `SRS-*`, `NFR-*`).
2. **Layering Discipline:** Strict adherence to `Route -> Middleware -> Controller -> App Service -> Repository -> Model`.
3. **No Unapproved Assumptions:** Gaps or conflicting requirements must be logged in `docs/open-decisions.md` rather than silently filled.
4. **Mandatory OpenAPI Documentation:** `openapi/openapi.yaml` updated **before** implementation. OpenAPI contract and implementation must be 100% in sync.
5. **Database Migration Rules:** All schema modifications require version-controlled migrations with reversible down scripts or forward-recovery plans.
6. **Automated Testing:** Unit tests for business logic, integration tests for DB queries, and contract tests for APIs.
7. **Changelog Discipline:** Updating `services/<service>/CHANGELOG.md` and root `CHANGELOG.md` under `[Unreleased]` is mandatory for every PR.
