# Business Rules — Module M2

Both source specifications define `BR-APT-*` rules with **different numbering**. Both sets are preserved below with explicit prefixes (`SPEC BR-APT-*` and `CONS BR-APT-*`) so there is zero ambiguity.

---

## 1. Operational & Enforcement Business Rules (`CC-M2-SPEC-v1.0` §7)

| Rule ID | Rule Statement | Scope / Endpoint | Enforcement Mechanism |
|---|---|---|---|
| **SPEC BR-APT-01** | A doctor **CANNOT** have more than one `SCHEDULED` or `CHECKED_IN` appointment in the same `appointmentDate` + `timeSlot`. Walk-ins do not use time slots and are exempt. | `POST /api/appointments` | Pre-insert conflict query + PostgreSQL partial unique index (`400 SLOT_UNAVAILABLE`). |
| **SPEC BR-APT-02** | An appointment **CANNOT** be booked on a past date or an Admin-configured holiday/closure date. | `POST /api/appointments` | Date & `blockedDates` validation before insert (`400 BLOCKED_DATE`). |
| **SPEC BR-APT-03** | An appointment in `IN_PROGRESS` status **CANNOT** be cancelled. It must be completed (even if the consultation is very brief). | `PUT /api/appointments/{id}/cancel` | Status transition guard (`400 INVALID_STATUS_TRANSITION`). |
| **SPEC BR-APT-04** | `[PROPOSED]` A doctor can only have **ONE** queue entry in `IN_PROGRESS` (`IN_CONSULTATION`) at any time. Calling a second patient while one is active is rejected. | `PUT /api/queue/{id}/call` | Transaction check + partial unique index on `(doctor_id, queue_date) WHERE status='IN_PROGRESS'` (`400 ANOTHER_IN_PROGRESS`). |
| **SPEC BR-APT-05** | A walk-in queue entry must reference an existing `ACTIVE` patient in Patient Service (`M1`). Walk-ins cannot create new patients. | `POST /api/queue/walk-in` | Synchronous `GET /api/patients/{id}` check (`404 PATIENT_NOT_FOUND`). |
| **SPEC BR-APT-06** | Cancellation reason is mandatory. Cancellations without a valid reason are rejected. | `PUT /api/appointments/{id}/cancel` | Input validation (`400 MISSING_REASON`). *(Code list vs free text: `OD-M2-07`)* |
| **SPEC BR-APT-07** | No-show can only be recorded for `SCHEDULED` appointments whose date and time slot have already passed. | `PUT /api/appointments/{id}/no-show` | Server timestamp check (`400 APPOINTMENT_IN_FUTURE`). *(Grace period: `OD-M2-12`)* |
| **SPEC BR-APT-08** | SMS notifications for appointment events **SHALL NOT** contain clinical information. Content limited to logistics (patient name, date/time, doctor name, clinic name/phone — subject to `OD-M2-10`). | Notification event payload builder | Strict allow-list DTO serializer stripping `reason` & clinical fields. |
| **SPEC BR-APT-09** | Queue position is recalculated when a `WAITING` entry is cancelled; entries behind it move forward by 1. | `PUT /api/appointments/{id}/cancel` (and queue cancel) | Transactional resequence `UPDATE` after status → `CANCELLED`. |
| **SPEC BR-APT-10** | Doctor view of queue is restricted to their own queue. A Doctor JWT **CANNOT** query another doctor's queue (`403 FORBIDDEN`). Nurse and Admin can query any doctor's queue. | `GET /api/queue`, queue stream | Compare `jwt.userId` against `doctorId` param when role is `Doctor`. |

---

## 2. Consolidated Domain Business Rules (`CC-M2-CONS-v1.1` §6.1)

| Rule ID | Rule Statement | Status | Consolidated Treatment & Open Links |
|---|---|---|---|
| **CONS BR-APT-01** | Queue numbers reset to `1` at the start of each calendar day. | Confirmed | Sequence resets daily at clinic date rollover. Numbering scope (per doctor vs department vs clinic-wide) open under `OD-M2-03`. |
| **CONS BR-APT-02** | A patient may appear on the queue only once per day per department. | `[PROPOSED]` | Do not enforce a department lock until stakeholders approve `OD-M2-04` and define departments. |
| **CONS BR-APT-03** | Queue status must progress forward-only (`WAITING -> CALLED -> IN_CONSULTATION -> COMPLETED`); no backward transitions. Cancellation is a separate path to `CANCELLED`. | Confirmed | Enforced in queue state machine. Alignment with `SPEC` 3-step queue (`WAITING -> IN_PROGRESS -> COMPLETED`) tracked in `OD-M2-06`. |
| **CONS BR-APT-04** | SMS reminders are only sent to patients with a valid phone number; missing phone number is **not** an error. | Confirmed | Log missing phone and continue booking/cancellation normally. |
| **CONS BR-APT-05** | Cancelled appointments are retained for audit/reporting and **not** physically deleted. | Confirmed | Never issue `DELETE FROM appointment_svc.appointments` or `queue_entries`. |
