# Architecture — Laboratory Management (M4)

## 1. Service Overview

The Laboratory Service is a standalone Node.js microservice deployed on the clinic's on-premises server. It communicates with other services exclusively through the API Gateway (synchronous) or the internal event bus (asynchronous). It owns its own PostgreSQL schema (`lab_db`) and no other service may access it directly (SRS-INT-23).

## 2. Technology Stack

| Component | Technology | Rationale |
|-----------|-----------|-----------|
| Runtime | Node.js ≥ 18 LTS | Consistent with all ClinicCare services (SRS-DEP-03) |
| Framework | Express.js (or equivalent) | Lightweight REST API |
| Database | PostgreSQL (`lab_db` schema) | Relational integrity for lab requests and catalogue |
| Migrations | Flyway | Versioned schema migrations (consistent with other services) |
| Authentication | JWT validation (middleware) | RS256 / HS256; Identity Service issues tokens |
| Event Bus | In-process emitter / Redis pub/sub / Kafka / RabbitMQ | SDD decision; this service consumes and publishes events |
| Android DB | SQLCipher (via React Native or equivalent) | Offline local store; encrypted (SRS-SEC-07) |
| File Storage | Local filesystem (server volume) | PDF/image attachments for results; encrypted volume (SRS-CON-01) |

## 3. Service Boundaries

```
┌─────────────────────────────────────────────────────────────────┐
│                       API Gateway                               │
│  JWT validation · Rate limiting · Role enforcement              │
└──────────┬──────────────────────────────────────┬──────────────┘
           │ REST (sync)                           │ REST (sync)
           ▼                                       ▼
┌─────────────────────┐                ┌─────────────────────────┐
│  Laboratory Service │                │  Clinical Service       │
│  ─────────────────  │                │  ─────────────────────  │
│  lab_db schema      │◄───────────────│  Publishes              │
│  LabRequest         │   event bus    │  lab.request.created.v1 │
│  TestCatalogue      │                └─────────────────────────┘
│                     │
│  Publishes:         │───────────────►  Notification Service
│  lab.result.        │   event bus       (in-app alert to doctor)
│  validated.v1       │
│                     │───────────────►  Audit Service
│                     │   event bus       (write events)
└─────────────────────┘
           │
           │ SQL
           ▼
┌─────────────────────┐
│   PostgreSQL        │
│   lab_db schema     │
│   lab_request       │
│   test_catalogue    │
└─────────────────────┘
```

## 4. Key Architectural Decisions

### 4.1 No Direct Cross-Service DB Access
Per SRS-INT-23, the Laboratory Service does not hold a connection to `patient_svc`, `clinical_db`, or any other service's schema. Patient demographics are looked up via the API Gateway if needed for report generation.

### 4.2 Event-Driven Lab Request Intake
Lab requests originate in the Clinical Service. The Clinical Service publishes `lab.request.created.v1`; the Laboratory Service consumes it and creates its own `LabRequest` record. This decouples the two services while ensuring the lab worklist is always populated.

### 4.3 Validation Gate (SRS-BRL-04)
The Laboratory Service does not publish `lab.result.validated.v1` until the validation step is explicitly completed. The Clinical Service and Notification Service do not receive any result signal until after this event. This is the enforcement mechanism for SRS-BRL-04.

### 4.4 PHI Minimisation in Events
Per SRS-INT-26, event payloads contain only the data required by consumers. The `lab.result.validated.v1` event carries `labRequestId`, `patientId`, `testName`, `encounterId` — not the result value itself. The Clinical Service fetches the full result via API when it needs to display it.

### 4.5 Offline Android Support
Lab result entry is fully offline-capable. The Android app stores results in an encrypted SQLite (SQLCipher) local database and syncs to the server when connectivity is restored. The validation step, however, requires server connectivity to confirm the validated status and trigger the notification.

## 5. Non-Functional Targets (Laboratory Service)

| NFR | Target |
|-----|--------|
| NFR-PERF-01 | API response ≤ 2 s under 20 concurrent users |
| NFR-REL-01 | 99.5% availability during operating hours [PROPOSED] |
| SRS-VER-01 | ≥ 80% unit test line coverage |
| SRS-SEC-06 | PHI fields encrypted at rest (AES-256) |
