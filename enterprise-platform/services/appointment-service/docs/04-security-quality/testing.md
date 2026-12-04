# Testing & Step-Gate Verification Plan — Module M2

An implementing agent **must pass the tests in each gate before starting the next implementation phase**. This plan merges `CC-M2-SPEC-v1.0` §9 (`TC-APT-001..018`, `TC-NOT-APT-01..04`, `TC-APT-OFF-01..04`, `TC-APT-PERF-01..03`) and `CC-M2-CONS-v1.1` §12 (`SRS-VER-01..07`, minimum acceptance scenarios).

---

## 1. Functional Test Cases (`TC-APT-001` – `TC-APT-018`)

| TC ID | Requirement | Description | Method | Expected Result |
|---|---|---|---|---|
| **TC-APT-001** | `CMP-APT-001` / `SRS FR-APT-01` | Book valid appointment — no conflict | Integration | `201 Created`; `status = SCHEDULED`; visible on calendar |
| **TC-APT-002** | `CMP-APT-002` / `SPEC TC-APT-002` | Reject double-booking — same doctor, same slot (incl. concurrent calls) | Integration | `400 SLOT_UNAVAILABLE`; only 1 record created |
| **TC-APT-003** | `CMP-APT-002` / `CMP-APT-013` | Reject booking on holiday / closure date | Integration | `400 BLOCKED_DATE` |
| **TC-APT-004** | `CMP-APT-001` | Reject booking for non-existent patient | Integration | `404 PATIENT_NOT_FOUND` |
| **TC-APT-005** | `CMP-APT-005` / `SRS FR-APT-02` | Calendar day/week/month view shows all 6 statuses with correct status chips | UI | All statuses visible with distinct color chips |
| **TC-APT-006** | `CMP-APT-008` / `SRS FR-APT-03` | Real-time queue update across 2 LAN tablets | Integration | Tablet B updates within **≤ 2 seconds** of check-in on Tablet A |
| **TC-APT-007** | `CMP-APT-008` / `SRS FR-APT-03` | Queue displays truncated patient name (`"Ngwa Miracleanne Fomunyam"` → `"Ngwa M."`) | UI / API | Shows `"Ngwa M."` only; ≥ 14pt font on 10" tablet |
| **TC-APT-008** | `CMP-APT-004` / `SRS FR-APT-04` | Cancel `SCHEDULED` appointment with valid reason | Integration | `200 OK`; `status = CANCELLED`; reason stored; `appointment.cancelled` emitted |
| **TC-APT-009** | `CMP-APT-004` / `SPEC BR-APT-03` | Reject cancellation of `IN_PROGRESS` appointment | Integration | `400 INVALID_STATUS_TRANSITION` |
| **TC-APT-010** | `CMP-APT-004` / `CMP-APT-010` | Cancel `CHECKED_IN` appointment removes active queue entry | Integration | Queue entry `status = CANCELLED`; retained in history; active queue resequenced |
| **TC-APT-011** | `CMP-APT-011` / `SRS FR-APT-05` | Mark no-show for past `SCHEDULED` appointment | Integration | `200 OK`; `status = NO_SHOW`; audit log entry created |
| **TC-APT-012** | `CMP-APT-011` / `SPEC BR-APT-07` | Reject no-show for future appointment | Integration | `400 APPOINTMENT_IN_FUTURE` |
| **TC-APT-013** | `CMP-APT-007` / `SRS FR-APT-06` | Walk-in adds to queue without prior appointment | Integration | `201 Created`; `entryType = WALK_IN`; placed at tail (e.g., position 3 behind 2) |
| **TC-APT-014** | `CMP-APT-007` / `SPEC BR-APT-05` | Walk-in rejected for non-existent patient | Integration | `404 PATIENT_NOT_FOUND` |
| **TC-APT-015** | `CMP-APT-013` / `SRS FR-APT-07` | Admin blocks date (`2027-01-01`); subsequent booking fails | Integration | `400 BLOCKED_DATE`; non-Admin config write gets `403 FORBIDDEN` |
| **TC-APT-016** | `SPEC BR-APT-04` | Reject call-next when another patient is `IN_PROGRESS` | Integration | `400 ANOTHER_IN_PROGRESS` |
| **TC-APT-017** | `SPEC BR-APT-10` / `SRS-SEC-04` | Doctor A queries Doctor B's queue | Security | `403 FORBIDDEN` |
| **TC-APT-018** | `SPEC BR-APT-09` | Queue `[1, 2, 3]` position `2` cancelled → remaining resequenced | Integration | Remaining `WAITING` positions become `[1, 2]` |

### Additional Consolidated Scenarios (`CC-M2-CONS-v1.1` §12.1)
- **Reschedule History (`CMP-APT-003`):** Rescheduling updates active slot and records `oldAppointmentDate`, `oldTimeSlot`, `changedBy`, `changedAt` in `appointment_history`.
- **Same-Patient/Date Duplicate (`CMP-APT-002`):** Booking two appointments for the same patient on the same date triggers duplicate warning/handling per `OD-M2-01`.
- **Concurrent Queue Numbering (`CMP-APT-006`):** Parallel check-ins/walk-ins assign distinct sequential daily `queueNumber` values without collision, and reset to `1` on new calendar day.
- **Forward-Only Queue Transitions (`CMP-APT-009`):** Backward transitions (`COMPLETED → IN_PROGRESS`, etc.) rejected with `400 INVALID_STATUS_TRANSITION`.
- **Standalone Queue Cancel (`CMP-APT-010`):** Nurse cancelling a `WAITING` queue entry removes it from active view while retaining daily history.
- **Encounter Finalisation (`Section 6.2`):** Delivering `encounter.finalised` twice with same `eventId` is idempotent and emits `appointment.completed` once.

---

## 2. Notification Test Cases (`[BLOCKED: OD-05]`)

| TC ID | Requirement | Description | Status |
|---|---|---|---|
| **TC-NOT-APT-01** | `CMP-APT-012` / `FR-NOT-01` | Booking SMS sent with approved fields | Event payload tested; live SMS **BLOCKED: `OD-05`** |
| **TC-NOT-APT-02** | `CMP-APT-012` / `FR-NOT-01` | Cancellation SMS sent (and 24h reminder / `queue.called` per `OD-M2-09`) | Event payload tested; live SMS **BLOCKED: `OD-05`** |
| **TC-NOT-APT-03** | `SRS-SEC-13` / `SPEC BR-APT-08` | SMS payload contains **zero** clinical info (`reason`, diagnosis, notes, medication) | **Must pass in unit/contract suite now**; live SMS **BLOCKED: `OD-05`** |
| **TC-NOT-APT-04** | `CONS BR-APT-04` | No SMS sent if patient has no phone; booking/cancel still succeeds | **Must pass at event boundary now**; live SMS **BLOCKED: `OD-05`** |

---

## 3. Offline & Sync Test Cases (`TC-APT-OFF-01` – `04`)

| TC ID | Requirement | Description | Expected Result |
|---|---|---|---|
| **TC-APT-OFF-01** | `FR-SYN-01`, `CMP-APT-001` | Book appointment on tablet while LAN disconnected | Saved locally in encrypted SQLite outbox; no error shown |
| **TC-APT-OFF-02** | `SRS-INT-40` | Appointment status changed on server while offline; tablet reconnects | Server timestamp wins; tablet state matches server; no data loss |
| **TC-APT-OFF-03** | `CMP-APT-008`, `OD-M2-08` | Queue display on tablet while LAN disconnected | Warning banner (`"Sync required for live queue"`); cached queue read-only; no crash; no local queue writes unless `OD-M2-08` approved |
| **TC-APT-OFF-04** | `SRS-INT-36`, `FR-SYN-03` | Offline appointment created; tablet reconnects | Syncs to server within **≤ 5 minutes** of reconnection |

---

## 4. Performance & Security Verification (`TC-APT-PERF-01` – `03`, `SRS-VER-05`)

| TC ID | Requirement | Benchmark / Test | Pass Criterion |
|---|---|---|---|
| **TC-APT-PERF-01** | `NFR-PERF-01` | `POST /api/appointments` under 20 concurrent users | **p95 ≤ 2 seconds** |
| **TC-APT-PERF-02** | `NFR-PERF-01` | `GET /api/queue` under 20 concurrent users | **p95 ≤ 2 seconds** |
| **TC-APT-PERF-03** | `SRS-PERF-02` | Sync batch of 100 offline appointment ops on 10 Mbps LAN | **Completes ≤ 60 seconds** |
| **SRS-VER-05** | Security | Auth bypass, RBAC matrix (`1.4`), SQL injection, PII/PHI leak checks | Zero high/critical failures |
| **SRS-VER-07** | UAT (Sprint 8) | Trained clinic staff execute full E2E scenarios | 100% P1 workflows signed off |
