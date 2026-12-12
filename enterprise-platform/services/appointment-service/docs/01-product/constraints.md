# Constraints — Module M2

Consolidated from `CC-M2-CONS-v1.1` §6.2 & §6.3 and `CC-M2-SPEC-v1.0` §8.

---

## 1. Technical & Architectural Constraints

| Area | Constraint | Source | Implementation Impact |
|---|---|---|---|
| **Microservice Data Ownership** | `appointment-svc` owns schema `appointment_svc` exclusively; no cross-service DB reads/writes (`SRS-INT-23`). | `CONS §1.4`, `SPEC §5` | No SQL FKs to `patient_svc` or `identity_svc`. Use REST APIs + domain events only. |
| **Operating Environment** | On-premises clinic server + clinic LAN; Android tablets & desktop/web clients; **no cloud dependency** for core operations. | `CONS §6.2` | All containers, Postgres, gateway, and event bus must run fully on local LAN/on-prem. |
| **API Transport & Envelope** | Synchronous REST over HTTPS (TLS 1.2+) with standard response envelope (`SRS-INT-11`) and propagated `Correlation-ID` (`SRS-INT-24`). | `CONS §10.3`, `SPEC §4` | Every request/response carries `requestId` / `Correlation-ID`; internal mTLS (`SRS-INT-12`) `[PROPOSED]`. |
| **Event-Driven Patterns** | Async messaging for notifications/downstream (`SRS-INT-22`); unique versioned event IDs; at-least-once delivery; idempotent consumers; dead-letter store + Admin alert (`SRS-INT-25..29`). | `CONS §10.3` | Prototype may use HTTP calls (`OD-08`), but event schemas & handlers must be idempotent from Day 1. |
| **Patient ID Convention** | `patientId` stores Patient Management internal `UUID(36)`; human-readable `clinicId` is display-only (format/check-digit pending `OD-01`). | `CONS §9.1`, `SPEC OD-01` | Keep lookup abstraction flexible for `clinicId` / barcode search without altering `UUID` storage. |

---

## 2. Performance, Scale & Availability Constraints

| ID | Metric / Target | Source |
|---|---|---|
| **NFR-PERF-01** | Standard API response time (booking, schedule, queue retrieval) **≤ 2 seconds** (p95) under **≤ 20 concurrent LAN users**. | `SPEC §8.1`, `CONS §6.2` |
| **SRS-SCL-01** | System supports at least **50 concurrent LAN users** overall. | `CONS §6.2` |
| **SRS-PERF-02** | Offline synchronization of a **100-operation batch** completes **≤ 60 seconds** on a **10 Mbps LAN** (within 5 min of reconnect per `FR-SYN-03`). | `SPEC §8.1`, `TC-APT-OFF-04` |
| **NFR-REL-01** | Service availability **≥ 99.5%** during clinic operating hours (Mon–Sat). | `SPEC §8.2` |
| **SRS-REL-02/03** | Server recovers within **5 minutes** after unexpected restart; committed transactions are durable (ACID). | `CONS §6.2` |
| **Real-Time Queue Refresh** | Authenticated SSE notifications trigger queue refresh within **≤ 2 seconds** (`TC-APT-006`); manual refresh remains available during stream outage. | User-approved `OD-M2-16`, `SPEC §9.1`, `CONS §6.2` |

---

## 3. Usability, Localisation & Format Constraints

| ID | Constraint | Requirement |
|---|---|---|
| **SRS-USE-01** | Tablet Ergonomics | Legible at arm's length on **10-inch Android tablets**: font size **≥ 14pt**, high-contrast status color chips. |
| **SRS-LOC-01** | Bilingual UI | All UI labels, buttons, validation/error messages, and status chips support **English (`en`)** and **French (`fr`)** controlled by user profile language. |
| **SRS-LOC-02 / INT-09** | Date/Time Formats | Display dates in **`DD/MM/YYYY`** in UI; store and transport dates/timestamps in **ISO 8601** (`YYYY-MM-DD`, `HH:MM`, UTC timestamps) in API & DB. |

### Exact French Status Labels (`SPEC §8.5`)
| English Status | French Label (`Statut (Français)`) |
|---|---|
| `SCHEDULED` | `PLANIFIÉ` |
| `CHECKED_IN` | `ENREGISTRÉ` |
| `IN_PROGRESS` | `EN COURS` |
| `COMPLETED` | `TERMINÉ` |
| `CANCELLED` | `ANNULÉ` |
| `NO_SHOW` | `ABSENT` |
| `WAITING` | `EN ATTENTE` |

*(Note: If `CALLED` and `IN_CONSULTATION` are retained per `CC-M2-CONS-v1.1`, confirm official French translations—e.g. `APPELÉ`, `EN CONSULTATION`—with Product Owner during `OD-M2-06` review.)*

---

## 4. Offline & Project Delivery Constraints

- **Offline Policy Conflict (`OD-M2-08`):**
  - `SRS §7.1` / `SRS-INT-31`: Client caches today + next 7 days per doctor in encrypted local SQLite; **queue management is read-only cache** (`"Sync required for live queue"` banner); new offline appointments allowed and synced via server-timestamp last-write-wins (`SRS-INT-40`).
  - `FRS UC-APT-02`: Describes generating provisional queue numbers offline and syncing on reconnect.
  - **Rule for Agents:** Implement the **SRS read-only queue + offline new-appointment outbox** by default, and do **not** enable offline queue-number generation unless `OD-M2-08` is explicitly approved.
- **Project Delivery Envelope (`CONS §6.2`):** 18,000,000 XAF overall project budget, 4 developers, 6-month / 8-sprint window (M2 scheduled in Sprint 3, UAT in Sprint 8).
