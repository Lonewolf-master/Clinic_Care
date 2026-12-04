# State Machines — Module M2

Module M2 maintains **two distinct lifecycles**: `Appointment` (scheduling lifecycle) and `QueueEntry` (waiting-room & consultation lifecycle). Per `CC-M2-CONS-v1.1` §4.1, **Appointment status and Queue status must remain separate fields/entities** and must not overload one enum.

---

## 1. Appointment State Machine

### States
`SCHEDULED`, `CHECKED_IN`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`, `NO_SHOW`

```mermaid
stateDiagram-v2
    [*] --> SCHEDULED : Book Appointment (Nurse/Admin)
    [*] --> CHECKED_IN : Walk-In Added (Nurse/Admin, isWalkIn=true)
    SCHEDULED --> CHECKED_IN : Check-In (Nurse/Admin)
    SCHEDULED --> CANCELLED : Cancel with Reason (Nurse/Admin)
    SCHEDULED --> NO_SHOW : Mark No-Show after slot time (Nurse/Admin)
    CHECKED_IN --> IN_PROGRESS : Call Patient / Start Consult (Doctor)
    CHECKED_IN --> CANCELLED : Cancel with Reason (Nurse/Admin)
    IN_PROGRESS --> COMPLETED : encounter.finalised event (Clinical Svc)
```

### Transition Table & Guards

| From | To | Trigger / Endpoint | Allowed Actors | Guards / Side Effects |
|---|---|---|---|---|
| `(none)` | `SCHEDULED` | `POST /api/appointments` | `Nurse`, `Admin` | Valid patient/doctor/slot, not blocked/past, no doctor slot conflict. Emits `appointment.booked`. |
| `(none)` | `CHECKED_IN` | `POST /api/queue/walk-in` | `Nurse`, `Admin` | `isWalkIn = true`. Creates linked `QueueEntry` (`WAITING`). Emits `appointment.checked_in`. |
| `SCHEDULED` | `CHECKED_IN` | `PUT /api/appointments/{id}/checkin` | `Nurse`, `Admin` | Creates linked `QueueEntry` (`WAITING`). Emits `appointment.checked_in`. |
| `SCHEDULED` | `CANCELLED` | `PUT /api/appointments/{id}/cancel` | `Nurse`, `Admin` | Mandatory `cancellationReason`. Slot freed. Emits `appointment.cancelled`. |
| `CHECKED_IN` | `CANCELLED` | `PUT /api/appointments/{id}/cancel` | `Nurse`, `Admin` | Mandatory `cancellationReason`. Cancels linked `WAITING` `QueueEntry` & resequences queue. Emits `appointment.cancelled`. |
| `SCHEDULED` | `NO_SHOW` | `PUT /api/appointments/{id}/no-show` | `Nurse`, `Admin` | Server time > appointment slot (+ grace period per `OD-M2-12`). Writes audit log. |
| `CHECKED_IN` | `IN_PROGRESS` | `PUT /api/queue/{queueEntryId}/call` | `Doctor` *(own queue)* | Triggered when queue entry starts consultation. |
| `IN_PROGRESS` | `COMPLETED` | `encounter.finalised` event | System (`M3`) | Idempotent. Sets `completedAt` on `QueueEntry`, emits `appointment.completed`. |
| `IN_PROGRESS` | `CANCELLED` / `NO_SHOW` | **FORBIDDEN** | — | Rejected with `400 INVALID_STATUS_TRANSITION` (`SPEC BR-APT-03`). |
| `COMPLETED` / `CANCELLED` / `NO_SHOW` | *(any)* | **FORBIDDEN (Terminal)** | — | Rejected with `400 INVALID_STATUS_TRANSITION`. |

---

## 2. Queue Entry State Machine (Reconciling `SPEC` vs `CONS`)

There is a naming/granularity difference between the two source documents that is tracked under **`OD-M2-06`**:
- **`CC-M2-SPEC-v1.0` §5.2 (3 active states):** `WAITING -> IN_PROGRESS -> COMPLETED` (plus `CANCELLED`)
- **`CC-M2-CONS-v1.1` §4.1 & `CMP-APT-009` (4 active states):** `WAITING -> CALLED -> IN_CONSULTATION -> COMPLETED` (plus `CANCELLED`)

```mermaid
stateDiagram-v2
    [*] --> WAITING : Check-In or Walk-In
    WAITING --> CALLED : Call Patient (CONS model / Optional Step)
    CALLED --> IN_CONSULTATION : Patient Enters / Start Consult (CONS model)
    WAITING --> IN_PROGRESS : Call Next / Start Consult (SPEC direct transition)
    IN_CONSULTATION --> COMPLETED : encounter.finalised (M3)
    IN_PROGRESS --> COMPLETED : encounter.finalised (M3)
    WAITING --> CANCELLED : Appointment Cancelled or Queue Cancelled
    CALLED --> CANCELLED : Patient No-Show / Left Before Consult (Confirm OD-M2-06)
```

### Implemented
- `QUEUE_TWO_STEP_CALL=false` (default): `PUT /queue/{id}/call` does `WAITING → IN_PROGRESS`, setting `called_at` and `consultation_started_at` together.
- `QUEUE_TWO_STEP_CALL=true`: `call` does `WAITING → CALLED` (sets `called_at`, audit `QUEUE_CALLED`); `PUT /queue/{id}/start` does `CALLED → IN_PROGRESS` (sets `consultation_started_at`, emits `appointment.started`). The appointment stays `CHECKED_IN` until start.
- `CALLED → CANCELLED` is **not** implemented (still open under `OD-M2-06`); cancelling the appointment of a called patient is refused.
- `queue.called` is emitted on call (either flow) only when `ENABLE_QUEUE_CALLED_SMS=true`.

### Implementation Strategy Pending `OD-M2-06` Confirmation
1. **Default Physical/API State Machine:**
   - Support **`WAITING`**, **`CALLED`** *(optional intermediate step if `queue.called` SMS / pre-call is enabled)*, **`IN_PROGRESS`** *(aliased/mapped to `IN_CONSULTATION` in domain vocabulary)*, **`COMPLETED`**, and **`CANCELLED`**.
   - If `CC-M2-SPEC-v1.0` single-click "Call Next / Start Consultation" is used (`PUT /api/queue/{id}/call`), transition `WAITING → IN_PROGRESS` directly (recording `calledAt = consultationStartedAt = NOW()`).
   - If `CC-M2-CONS-v1.1` two-step call (`CALL` → `START CONSULTATION`) is confirmed via `OD-M2-06`, enable `WAITING → CALLED` (sets `calledAt`, emits `queue.called`) followed by `CALLED → IN_PROGRESS / IN_CONSULTATION` (sets `consultationStartedAt`, emits `queue.consultation_started` / `appointment.started`).
2. **Strict Invariants (Always Enforced):**
   - **Forward-only progression (`CONS BR-APT-03`):** Backward transitions (`COMPLETED → IN_PROGRESS`, `IN_PROGRESS → WAITING`, `CALLED → WAITING`, `CANCELLED → WAITING`) are always rejected with `400 INVALID_STATUS_TRANSITION` returning `{ currentStatus, allowedNextStatuses }`.
   - **Single active consult per doctor (`SPEC BR-APT-04`):** A doctor cannot have >1 entry in `IN_PROGRESS` / `IN_CONSULTATION` simultaneously (`400 ANOTHER_IN_PROGRESS`).
   - **Admin override on `IN_PROGRESS → CANCELLED` (`SPEC §5.2`):** Do **not** expose in normal Nurse/Doctor UI; confirm under `OD-M2-18` whether an Admin-only audited override endpoint is desired.
