# Module 11: Non-Functional Requirements, Cross-Cutting Architecture & Traceability Matrix

**System:** ClinicCare — Patient Management System

**Client:** Santé Plus Polyclinic, Bamenda, Cameroon

**Responsible Scope:** Platform-Wide Architecture, Infrastructure, Security, Localization & QA Governance

**Target Delivery:** Continuous Across Sprints 1–8

**Baseline Sources:** ClinicCare FRS v1.0 (§6–§8) & ClinicCare SRS v1.0 (§8–§17)

## 1. Overview & Purpose

### 1.1 Scope

While Modules 1 through 10 specify the functional domain capabilities of ClinicCare across individual microservices, **Module 11** defines the system-wide **Non-Functional Requirements (NFRs)**, **cross-cutting architectural standards** (bilingual localization, API conventions, event-driven messaging, data encryption, disaster recovery, and hardware deployment topology at Santé Plus Polyclinic in Bamenda), **open decision governance**, and the **end-to-end Requirements Traceability Matrix (RTM)** linking FRS requirements, SRS specifications, microservices, and verification test suites.

### 1.2 Architectural Summary

ClinicCare is deployed as an **on-premise, offline-first modular microservices platform** hosted on a local clinic server cluster at Santé Plus Polyclinic (with optional encrypted cloud backup replication when WAN bandwidth permits). Client workstations include **$\ge 10\text{-inch}$ Android clinical tablets** (consultation rooms, triage, ward, dispensary) and **desktop web terminals** (reception, laboratory, cashier, administration) connected over an enterprise clinic Wi-Fi/LAN network backed by UPS and generator power.

## 2. Non-Functional Requirements (Consolidated FRS & SRS)

### 2.1 Performance & Responsiveness (`NFR-PRF`)

| Req. ID | Category | Requirement Description | Target Metric / Threshold | Verification Method |
| :--- | :--- | :--- | :--- | :--- |
| **NFR-PRF-01** | UI & Search Latency | Patient lookup (by Clinic ID, name, or phone) and offline ICD-10 type-ahead search shall return results without perceptible delay. | $\le 500\text{ ms}$ (local/LAN) | Automated Performance Test |
| **NFR-PRF-02** | API Response Time | 95th-percentile (`p95`) response time for standard synchronous REST API reads and writes over the clinic LAN. | $\le 800\text{ ms}$ (`p95`); $\le 2.0\text{ s}$ (`p99`) | Load / API Benchmark |
| **NFR-PRF-03** | Cross-Module Event Propagation | Electronic prescriptions (`prescription.created`) and lab requests (`labRequest.created`) shall appear on Pharmacy and Lab worklists promptly. | $\le 30\text{ seconds}$ (end-to-end) | Integration Test |
| **NFR-PRF-04** | Real-Time Clinical Alerts | Validated laboratory results shall trigger an in-app notification to the ordering physician immediately upon sign-off. | $\le 30\text{ seconds}$ | Integration Test |
| **NFR-PRF-05** | Analytical Dashboard Load | Role-scoped dashboards and standard 30-day reports shall render completely without blocking transactional services. | $\le 3.0\text{ seconds}$ | Performance Test |
| **NFR-PRF-06** | Concurrent Clinic Load | The on-premise LAN server shall support simultaneous active clinic operations without degradation during peak OPD hours. | $\ge 50$ concurrent active staff sessions & $\ge 300$ daily patient visits | Stress / Concurrency Test |

### 2.2 Reliability, Availability & Offline Resilience (`NFR-REL`)

| Req. ID | Category | Requirement Description | Target Metric / Threshold | Verification Method |
| :--- | :--- | :--- | :--- | :--- |
| **NFR-REL-01** | LAN Server Availability | Core on-premise ClinicCare services shall remain available during clinic operating hours ($24/7$ emergency & OPD coverage). | $\ge 99.5\%$ uptime on clinic LAN | Uptime Telemetry & Inspection |
| **NFR-REL-02** | Autonomous Offline Endurance | Client tablets and terminals shall operate continuously without LAN or internet connectivity during network/power switchovers. | $\ge 8\text{ hours}$ uninterrupted offline operation | Offline Endurance Test |
| **NFR-REL-03** | Post-Outage Sync Convergence | Queued offline mutations across reconnecting clinic devices shall synchronize bi-directionally with the LAN server automatically. | $\le 5\text{ minutes}$ for full queue flush post-reconnection | Sync Integration Test |
| **NFR-REL-04** | Zero Data Loss & RPO/RTO | Automated encrypted local backups (to secondary NAS/external drive) and optional off-site encrypted backups shall protect clinical/financial records. | $\text{RPO} \le 1\text{ hour}$ (WAL/incremental); $\text{RTO} \le 2\text{ hours}$ | Backup & Restore Drill |
| **NFR-REL-05** | Message Broker Durability | Domain events (`prescription.created`, `lab.results.validated`, `medication.dispensed`) shall use persistent queues with dead-letter handling (`DLQ`). | $0$ lost messages across service restarts | Chaos / Restart Test |

### 2.3 Security, Privacy & Data Protection (`NFR-SEC`)

| Req. ID | Category | Requirement Description | Target Metric / Threshold | Verification Method |
| :--- | :--- | :--- | :--- | :--- |
| **NFR-SEC-01** | Transport Encryption | All client-to-gateway and inter-service communications over clinic Wi-Fi/LAN and WAN shall be encrypted in transit. | TLS 1.2 / TLS 1.3 mandatory (HTTPS / WSS) | Security Scan / Inspection |
| **NFR-SEC-02** | Encryption at Rest (Server & Client) | Server databases, backups, and local offline client caches (SQLCipher / IndexedDB) storing PHI shall be encrypted at rest. | AES-256 encryption mandatory | Security Audit & Inspection |
| **NFR-SEC-03** | Authentication & Credential Hashing | Staff passwords shall be salted and hashed using modern memory-hard algorithms; sessions use short-lived signed tokens. | Argon2id (or bcrypt $\ge 12$); RS256 JWT ($15\text{ min}$ TTL) | Code & Security Inspection |
| **NFR-SEC-04** | Role-Based Access Control (RBAC) | Strict least-privilege authorization enforced at API Gateway and microservice layers across all 7 canonical roles. | $100\%$ of endpoints protected; unauthorized access returns `403` | Penetration / RBAC Matrix Test |
| **NFR-SEC-05** | Tamper-Evident Audit Logging | All PHI reads/writes, clinical finalizations, dispensing, payments, and Admin overrides shall be logged immutably with SHA-256 hash chaining. | $100\%$ coverage of sensitive operations; zero update/delete permissions | Audit Integrity Verification |
| **NFR-SEC-06** | PHI Minimization in External Channels | Outbound SMS notifications and external logs shall never contain clinical diagnoses, test names, or drug names. | $0$ PHI fields permitted in SMS/external payloads | Payload & Template Inspection |

### 2.4 Usability, Localization & Hardware Compatibility (`NFR-USA`)

| Req. ID | Category | Requirement Description | Target Metric / Threshold | Verification Method |
| :--- | :--- | :--- | :--- | :--- |
| **NFR-USA-01** | Bilingual Localization (`EN` / `FR`) | Full user interface, validation errors, receipts, lab reports, and analytical exports shall support instant runtime switching between English and French (Cameroon official languages). | $100\%$ UI & report string coverage in `EN` and `FR` | Bilingual UI Walkthrough |
| **NFR-USA-02** | Tablet & Desktop Ergonomics | Responsive UI optimized for $\ge 10\text{-inch}$ Android tablets (portrait/landscape) and desktop browsers ($1366\times 768$ and above). | Touch targets $\ge 44\times 44\text{ dp}$; zero horizontal scroll | Multi-Device UI Testing |
| **NFR-USA-03** | Currency & Date Standardization | All monetary figures formatted in Central African CFA Francs (`XAF`, zero decimals); clinical timestamps stored in ISO 8601 UTC and displayed in `Africa/Douala` (`WAT`, `UTC+1`). | $100\%$ compliance across Billing, Pharmacy, and Reporting | Functional & UI Test |
| **NFR-USA-04** | Unsaved Draft & Lock Protection | Navigation away from dirty clinical forms triggers a confirmation prompt; 15-minute idle lock preserves local encrypted drafts safely. | Zero accidental draft loss during screen lock or navigation | Usability & Session Test |

### 2.5 Maintainability, Interoperability & Standards (`NFR-MNT`)

| Req. ID | Category | Requirement Description | Target Metric / Threshold | Verification Method |
| :--- | :--- | :--- | :--- | :--- |
| **NFR-MNT-01** | Standardized REST & Event Contracts | All synchronous APIs adhere to `/api/v1/*` with standard JSON envelopes and `X-Correlation-ID` tracing; domain events use semantic versioning (`*.v1`). | OpenAPI 3.1 & AsyncAPI schemas validated in CI/CD | Contract Testing |
| **NFR-MNT-02** | Clinical Coding & Regulatory Alignment | Offline-bundled WHO ICD-10 diagnosis codes and MINSANTE / DHIS2-compatible age-sex morbidity cohort aggregations. | Validated against Cameroon District Health reporting template | Clinical & Reporting UAT |
| **NFR-MNT-03** | Containerized Local Deployment | All microservices packaged as reproducible Docker containers orchestrated locally (Docker Compose / lightweight K3s) with automated health checks. | Single-command deployment & automated container restart | Deployment & Recovery Test |

## 3. Cross-Cutting Platform Standards

### 3.1 Standard REST API Response Envelope & Error Codes

Every synchronous endpoint exposed through the ClinicCare API Gateway (`/api/v1/*`) returns a uniform JSON envelope with `X-Correlation-ID` header propagation:

* **Success Envelope (`200 OK` / `201 Created`):**
  ```json
  {
    "success": true,
    "data": { "...": "..." },
    "meta": {
      "correlationId": "uuid-v4",
      "timestamp": "2026-12-04T04:48:00Z"
    }
  }
  ```
* **Error Envelope (`400`, `401`, `403`, `404`, `409`, `422`, `500`):**
  ```json
  {
    "success": false,
    "error": {
      "code": "ERR_BUSINESS_RULE",
      "messageEn": "Cannot finalize encounter without at least one ICD-10 diagnosis.",
      "messageFr": "Impossible de finaliser la consultation sans au moins un diagnostic CIM-10.",
      "details": []
    },
    "meta": {
      "correlationId": "uuid-v4",
      "timestamp": "2026-12-04T04:48:00Z"
    }
  }
  ```

### 3.2 Canonical Role-to-Module Permission Matrix

| Module / Capability | `Admin` | `Doctor` | `Nurse` | `Receptionist` | `Laboratory` | `Pharmacist` | `Cashier` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **M1: Patient Registration & Search** | Read/Edit | Read | Read | **Full CRUD** | Read (Summary) | Read (Summary) | Read (Summary) |
| **M2: Appointments & Queue** | Full | Call/Complete | Triage/Call | **Full CRUD** | — | — | View Status |
| **M3: Clinical / EMR (SOAP, Rx, Lab Order)** | Read / Unlock | **Full Author** | Vitals / Read | — | — | — | — |
| **M4: Laboratory Worklist & Validation** | Catalogue/Read | Order / View Validated | — | — | **Full Process** | — | — |
| **M5: Pharmacy Dispensing & Stock** | Catalogue/Adj | Prescribe | — | — | — | **Full Dispense/Stock** | — |
| **M6: Billing, Invoices & Payments (`XAF`)** | Tariff/Credit Note | — | — | View Balance | — | — | **Full Collect/Receipt** |
| **M7: Reporting & Analytics** | **All Reports** | Clinical/ICD-10 | — | — | Lab TAT/Vol | Stock/Dispense | Shift Cash-Up |
| **M8: Notifications & Alerts** | Config + Alerts | Clinical Alerts | Alerts | Alerts | Alerts | Stock/Expiry Alerts | Alerts |
| **M9: IAM, RBAC & Audit Logs** | **Full Admin** | Self Password | Self Password | Self Password | Self Password | Self Password | Self Password |
| **M10: Offline Sync & Conflict Resolution** | **All Conflicts** | Clinical Conflicts | Local Sync | Local Sync | Local Sync | Stock Conflicts | Local Sync |

## 4. Consolidated Open Decisions Register (`OD-01` to `OD-12`)

The following open operational and clinical governance items require formal sign-off from Santé Plus Polyclinic stakeholders (`[PO]` Product Owner, `[Clinical]` Medical Director, `[Pharmacy]`, `[Finance]`) prior to final User Acceptance Testing (UAT):

| Decision ID | Module | Governance Topic | Owner | Target Resolution |
| :--- | :--- | :--- | :--- | :--- |
| **OD-01** | M1 (Patient) | Confirm exact national ID / biometric photo capture requirements and Clinic ID prefix format (`SPC-YYYY-NNNNN`). | `[PO]` / Reception | Sprint 1 |
| **OD-02** | M2 (Queue) | Confirm triage priority color rules (`EMERGENCY`, `URGENT`, `STANDARD`) and auto-no-show timeout window. | `[Clinical]` | Sprint 2 |
| **OD-03** | M3 (EMR) | Confirm physiological min/max validation thresholds for vital signs (BP, pulse, temperature, SpO2, RR). | `[Clinical]` | Sprint 3 |
| **OD-04** | M3 / M9 | Confirm Admin break-glass emergency unlock governance and whether an append-only addendum workflow is preferred. | `[PO]` / `[Clinical]` | Sprint 4 |
| **OD-05** | M3 (EMR) | Confirm exact WHO ICD-10 edition/subset bundled offline and designate clinical maintenance ownership. | `[Clinical]` | Sprint 3 |
| **OD-06** | M4 (Lab) | Confirm whether entering lab technicians may self-validate routine assays or require senior lab officer sign-off. | `[Clinical]` / Lab | Sprint 4 |
| **OD-07** | M4 (Lab) | Confirm age/sex-stratified reference ranges for the initial Laboratory Test Catalogue pre-load. | `[Clinical]` / Lab | Sprint 4 |
| **OD-08** | M5 (Pharmacy) | Confirm generic brand substitution policy when a prescribed brand is out of stock (Pharmacist autonomy vs. Doctor approval). | `[Clinical]` / `[Pharmacy]` | Sprint 5 |
| **OD-09** | M6 (Billing) | Confirm maximum percentage discount limit permitted for Cashiers before requiring Admin PIN approval (default: $10\%$). | `[PO]` / `[Finance]` | Sprint 6 |
| **OD-10** | M6 (Billing) | Confirm list of approved Corporate/Insurance partner accounts and credit billing terms. | `[Finance]` | Sprint 6 |
| **OD-11** | M8 (Notify) | Select local Cameroon SMS gateway aggregator (MTN/Orange short-code/sender ID) and approve bilingual SMS templates. | `[PO]` / Admin | Sprint 7 |
| **OD-12** | M10 / NFR | Confirm local clinic server hardware specs, UPS/generator backup runtime, and secondary NAS backup location. | `[PO]` / IT Ops | Sprint 1 |

## 5. End-to-End Requirements Traceability Matrix (RTM)

| Module | FRS IDs | SRS IDs | Owning Microservice(s) | Sprint | Primary Verification Suite |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **M1: Patient Management** | `FR-PAT-01` – `FR-PAT-10` | `FR-PAT-01` – `FR-PAT-07` | `patient-service` | Sprint 1–2 | `TC-PAT-001` – `TC-PAT-006` |
| **M2: Appointments & Queue** | `FR-APT-01` – `FR-APT-11` | `FR-APT-01` – `FR-APT-07` | `appointment-service` | Sprint 2–3 | `TC-APT-001` – `TC-APT-006` |
| **M3: Clinical / EMR** | `FR-EMR-01` – `FR-EMR-14` | `FR-CLN-01` – `FR-CLN-09` | `clinical-service` | Sprint 4 | `TC-CLN-001` – `TC-CLN-009` |
| **M4: Laboratory Management** | `FR-LAB-01` – `FR-LAB-10` | `FR-LAB-01` – `FR-LAB-06` | `laboratory-service` | Sprint 4 | `TC-LAB-001` – `TC-LAB-006` |
| **M5: Pharmacy & Inventory** | `FR-PHM-01` – `FR-PHM-13` | `FR-PHM-01` – `FR-PHM-08` | `pharmacy-service` | Sprint 5 | `TC-PHM-001` – `TC-PHM-005` |
| **M6: Billing & Payments** | `FR-BIL-01` – `FR-BIL-12` | `FR-BIL-01` – `FR-BIL-08` | `billing-service` | Sprint 6 | `TC-BIL-001` – `TC-BIL-006` |
| **M7: Reporting & Analytics** | `FR-RPT-01` – `FR-RPT-10` | `FR-RPT-01` – `FR-RPT-07` | `reporting-service` | Sprint 7 | `TC-RPT-001` – `TC-RPT-005` |
| **M8: Notifications & Alerts** | `FR-NOT-01` – `FR-NOT-09` | `FR-NOT-01` – `FR-NOT-06` | `notification-service` | Sprint 7 | `TC-NOT-001` – `TC-NOT-005` |
| **M9: Admin, Security & Audit** | `FR-ADM-01` – `FR-ADM-12` | `FR-ADM-01` – `FR-ADM-08` | `identity-service`, `audit-service` | Sprint 1 & 8 | `TC-ADM-001` – `TC-ADM-007` |
| **M10: Offline Sync & Resilience** | `FR-SYN-01` – `FR-SYN-10` | `FR-SYN-01` – `FR-SYN-08` | `sync-service`, Client SQLCipher | Sprint 2 & 8 | `TC-SYN-001` – `TC-SYN-006` |
| **M11: Non-Functional & NFRs** | `NFR-01` – `NFR-18` | `NFR-PRF`, `REL`, `SEC`, `USA`, `MNT` | All Platform Services | Sprint 1–8 | `TC-NFR-001` – `TC-NFR-010` |