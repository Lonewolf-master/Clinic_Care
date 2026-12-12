# Unified Requirements & Backlog — Module M2

This document unifies all functional requirements from `CC-M2-CONS-v1.1` (`CMP-APT-001`–`013`), `CC-M2-SPEC-v1.0` (`SRS FR-APT-01`–`07`, `FR-NOT-01`, `SRS-INT-31/40`, `SRS-SEC-04/13`, `NFR-PERF-01`, `SRS-PERF-02`), and the consolidated product backlog (`PB-APT-001`–`018`).

> **Identifier Convention:** Both `CC-FRS-v1.0` and `CC-SRS-v1.0` reuse `FR-APT-01..07` for different features. Use **`CMP-APT-xxx`** as the primary unified functional requirement ID, with qualified source references (`FRS FR-APT-xx` / `SRS FR-APT-xx`).

---

## 1. Consolidated Functional Requirements (`CMP-APT-001` – `CMP-APT-013`)

| Unified ID | Requirement Statement | Actors / Priority | Source Traceability |
|---|---|---|---|
| **CMP-APT-001** | The system SHALL allow an authenticated Nurse or Admin to book an appointment for an existing patient (`patientId`, `appointmentDate`, `timeSlot`, `appointmentType`, `doctorId`, optional `reason`). | Nurse, Admin / Must Have + `SHALL` | `FRS FR-APT-01`; `SRS FR-APT-01` |
| **CMP-APT-002** | The system SHALL validate appointment date, schedule eligibility, and booking conflicts: reject past dates, reject times outside working hours/breaks or on closure dates, reject confirmed conflicts for the same doctor, and detect same-patient/same-date duplicates per `OD-M2-01`. | System / Must Have + `SHALL` | `FRS FR-APT-02`; `SRS FR-APT-01`, `FR-APT-07`, `§8.3` |
| **CMP-APT-003** | The system SHALL allow an authorised Nurse or Admin to reschedule an existing appointment to a new date/time, retaining prior date/time, actor, and timestamp in history and emitting a modified-appointment notification request per approved policy. | Nurse, Admin / Should Have + related `SHALL` | `FRS FR-APT-03`; `SRS FR-NOT-01` |
| **CMP-APT-004** | The system SHALL allow an authorised Nurse or Admin to cancel an appointment only after a cancellation reason is supplied. Status becomes `CANCELLED`, record is retained, any active `WAITING` queue entry is cancelled/resequenced, and cancellation notification is requested if phone exists. | Nurse, Admin / Should Have + `SHALL` | `FRS FR-APT-04`, `BR-APT-05`; `SRS FR-APT-04`, `FR-NOT-01`, `§8.3` |
| **CMP-APT-005** | The system SHALL provide appointment schedule views: daily schedule ordered by time, plus a visual calendar per doctor with Day, Week, and Month views showing all defined appointment statuses (`SCHEDULED`, `CHECKED_IN`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`, `NO_SHOW`). | Nurse, Doctor, Cashier (minimal projection) / Must Have + `SHALL` | `FRS FR-APT-05`, `§5.2.10`; `SRS FR-APT-02`; approved `OD-M2-18` |
| **CMP-APT-006** | When a scheduled patient is checked in, the system SHALL create a queue entry for the assigned doctor and allocate the next sequential daily queue number/position (resetting daily within approved scope `OD-M2-03`). | Nurse, Admin / Must Have + `SHALL` | `FRS FR-APT-06`, `§5.2.8`; `SRS FR-APT-03`; `INT-APT-03`; approved `OD-M2-18` |
| **CMP-APT-007** | The system SHALL allow a Nurse or Admin to add a registered walk-in patient to the queue without a prior appointment, visually distinguished from appointment-based entries (`WALK_IN` vs `APPOINTMENT`/`SCHEDULED`). | Nurse, Admin / Must Have + `SHALL` | `FRS FR-APT-06`, `UC-APT-02`; `SRS FR-APT-06`, `§8.3 isWalkIn`; approved `OD-M2-18` |
| **CMP-APT-008** | The system SHALL display the real-time doctor-specific waiting queue without manual reload, showing queue number/position, privacy-truncated patient name (`FirstName L.`), arrival time/entry type, current status, and estimated wait time. | Nurse, Doctor, Admin / Must Have + `SHALL` | `FRS FR-APT-07`, `§5.2.10`; `SRS FR-APT-03`; approved `OD-M2-16/18` |
| **CMP-APT-009** | The system SHALL support forward-only queue progression (`WAITING -> CALLED -> IN_CONSULTATION -> COMPLETED` per CONS / `WAITING -> IN_PROGRESS -> COMPLETED` per SPEC; see `OD-M2-06`) and a Doctor **Call Next Patient** action, rejecting invalid or backward transitions. | Doctor only; Nurse and Admin cannot progress the queue | `FRS FR-APT-08`; `SRS FR-APT-03`; approved `OD-M2-18` |
| **CMP-APT-010** | The system SHALL allow an authorised Nurse to cancel a queue entry; cancelled entries leave the active queue view and remain in daily queue history with audit trace. | Nurse / Should Have | `FRS FR-APT-09` |
| **CMP-APT-011** | The system SHALL allow an authorised Nurse or Admin to manually mark a `SCHEDULED` appointment as `NO_SHOW` after its scheduled date/time slot has passed, recording actor and timestamp in the audit log. | Nurse, Admin / `SHALL` | `FRS §5.2.8`; `SRS FR-APT-05`, `§8.3` |
| **CMP-APT-012** | The Appointment Service SHALL initiate notification events for booking, modification, and cancellation (`FR-NOT-01`), plus 24-hour reminders (FRS) and optional queue-called SMS (`FRS FR-APT-11`) when approved (`OD-M2-09`–`11`). Content must exclude clinical info (`SRS-SEC-13`). | System, Notification Service / `SHALL` + Should/Could | `FRS FR-APT-10`, `FR-APT-11`, `§5.2.9`; `SRS FR-NOT-01`, `FR-APT-04`, `SRS-SEC-13` |
| **CMP-APT-013** | The system SHALL provide Admin-only schedule configuration (working days, hours, break periods, slot duration, appointment types catalogue, holiday/closure dates) enforced during booking validation. | Admin / `SHALL` | `SRS FR-APT-07` |

---

## 2. Cross-Cutting Non-Functional, Security & Offline Requirements

| Requirement ID | Category | Requirement | Status |
|---|---|---|---|
| **SRS-INT-31** | Offline Cache | Local Android SQLite cache stores today + next 7 days of appointments per doctor at last sync. | In scope |
| **SRS-INT-40** | Conflict Resolution | Non-clinical fields (appointment status, queue position) use server-timestamp last-write-wins on sync. | In scope |
| **OD-M2-08 (Conflict)** | Offline Queue Writes | `FRS UC-APT-02` describes offline local queue numbers; `SRS §7.1` specifies read-only queue cache offline. | **Blocked: `OD-M2-08`** |
| **SRS-SEC-04** | Security / Privacy | Doctor accesses clinical view only for patients on own queue or owned encounter (emergency override TBD). | `[PROPOSED]` |
| **SRS-SEC-13** | Privacy / SMS | SMS notifications limited to logistics; zero clinical details (diagnosis, notes, medication). | Blocked: `OD-05` / `OD-M2-10` |
| **NFR-PERF-01** | Performance | API responses for booking and queue retrieval ≤ 2s p95 at ≤ 20 concurrent LAN users. | In scope |
| **SRS-PERF-02** | Sync Performance | Batch sync of 100 offline appointment ops completes ≤ 60s on 10 Mbps LAN. | In scope |
| **NFR-REL-01** | Availability | 99.5% uptime during clinic working hours (Mon–Sat); recovery ≤ 5 min after crash (`SRS-REL-02/03`). | In scope |
| **SRS-USE-01** | Tablet Usability | 10-inch Android tablet legible at arm's length: font size ≥ 14pt, high-contrast status chips. | In scope |
| **SRS-LOC-01/02** | Bilingual UI & Dates | Full English & French UI, errors, status labels; UI displays `DD/MM/YYYY`, API uses ISO 8601. | In scope |

---

## 3. Product Backlog (`PB-APT-001` – `PB-APT-018`)

| Backlog ID | Deliverable | Traceability | Priority | Dependencies |
|---|---|---|---|---|
| **PB-APT-001** | Appointment booking form & create API | `CMP-APT-001` | P1 - Must | Patient Svc, Identity, Gateway |
| **PB-APT-002** | Booking validation & conflict rules | `CMP-APT-002`, `013` | P1 - Must | `PB-APT-001`, conflict policy |
| **PB-APT-003** | Appointment calendar (day/week/month) & daily schedule | `CMP-APT-005` | P1 - Must | `PB-APT-001`, status model |
| **PB-APT-004** | Reschedule flow & `AppointmentHistory` | `CMP-APT-003` | P2 - Should | `PB-APT-001`, history/audit decision (`OD-M2-17`) |
| **PB-APT-005** | Appointment cancellation with reason & history retention | `CMP-APT-004` | P1 - Must | Notification Svc, reason format (`OD-M2-07`) |
| **PB-APT-006** | Scheduled check-in & queue entry creation | `CMP-APT-006` | P1 - Must | `PB-APT-001`, Patient Svc, queue model |
| **PB-APT-007** | Walk-in queue registration | `CMP-APT-007` | P1 - Must | Patient Svc, queue sequence policy |
| **PB-APT-008** | Daily queue numbering & daily reset | `CMP-APT-006`, `CONS BR-APT-01/02` | P1 - Must | Queue scope (`OD-M2-03`), concurrency lock |
| **PB-APT-009** | Doctor live waiting queue display (truncated names, wait est.) | `CMP-APT-008` | P1 - Must | Queue entity, Patient lookup, real-time transport |
| **PB-APT-010** | Queue state transition service & Call Next | `CMP-APT-009`, `010` | P1 - Must | Clinical Svc contract, role matrix |
| **PB-APT-011** | Manual no-show action | `CMP-APT-011` | P1 - Must | Appointment state model, grace policy (`OD-M2-12`) |
| **PB-APT-012** | Admin schedule configuration UI & API | `CMP-APT-013` | P1 - Must | Admin RBAC, config schema |
| **PB-APT-013** | Booking/modify/cancel SMS & 24h reminder events | `CMP-APT-004`, `012` | P2 - Should | Notification Svc, `OD-05`, `OD-M2-09/10` |
| **PB-APT-014** | Queue-called SMS event (`queue.called`) | `CMP-APT-012` | P3 - Could | Notification Svc, `OD-M2-09` |
| **PB-APT-015** | Complete REST contracts & versioned idempotent events | `INT-APT-01..10`, `SRS-INT-21..29` | P1 - Must | API Gateway, downstream services |
| **PB-APT-016** | RBAC, audit logging, bilingual EN/FR UI, ≥14pt tablet UI | `SRS-SEC-*`, `SRS-LOC-01/02`, `SRS-USE-01` | P1 - Must | Identity Svc, i18n, security review |
| **PB-APT-017** | Offline cache / queue behavior | `SRS-INT-30..42`, `UC-APT-02` | P1 - **Blocked** | Sync Svc, `OD-M2-08` PO sign-off |
| **PB-APT-018** | Full verification & Sprint 8 UAT | `TC-APT-001..018`, `SRS-VER-01..07` | P1 - Must | All M2 backlog items |
