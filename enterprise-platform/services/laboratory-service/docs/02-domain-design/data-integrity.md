# Data Integrity — Laboratory Management (M4)

## 1. Integrity Constraints Overview

| Constraint Type | Entity | Rule |
|----------------|--------|------|
| Primary key | `lab_request`, `test_catalogue` | UUID v4; system-generated |
| Unique | `test_catalogue.test_code` | Unique across all entries |
| Foreign key | `lab_request.test_id` → `test_catalogue.test_id` | RESTRICT on delete |
| Check | `ref_range_low < ref_range_high` | Prevents inverted ranges |
| Check | `specimen_received_at` NULL when REQUESTED | Enforces receipt flow |
| Check | `validated_by` / `validated_at` NOT NULL when VALIDATED/AVAILABLE | Enforces validation gate |
| Trigger | `specimen_received_at` immutability | Cannot be changed once set |
| Trigger | `validated_at` / `validated_by` immutability | Cannot be changed once set |
| No DELETE | `test_catalogue` | Soft-delete only (`isActive = false`) |

---

## 2. Status Transition Integrity

The following transitions are the ONLY valid ones. Any other transition MUST return HTTP 422.

| From | To | Enforced By |
|------|----|------------|
| REQUESTED | SPECIMEN_RECEIVED | Service layer; also DB CHECK on `specimen_received_at` |
| SPECIMEN_RECEIVED | IN_PROGRESS | Service layer |
| IN_PROGRESS | RESULT_PENDING_VALIDATION | Service layer |
| RESULT_PENDING_VALIDATION | VALIDATED | Service layer; `validated_by` and `validated_at` written atomically |
| VALIDATED | AVAILABLE | Service layer; triggers event publish |
| Any pre-VALIDATED | CANCELLED | Service layer; cancellation reason required |

**Forbidden:** Any backward transition. Any skip of intermediate states.

---

## 3. Validation Gate (SRS-BRL-04)

The validation gate is enforced at two layers:

**Layer 1 — Application:** The `PUT /api/lab-requests/{id}/validate` endpoint performs role check (LABORATORY), status check (must be RESULT_PENDING_VALIDATION), and writes `validatedBy` + `validatedAt` in the same transaction as the status update.

**Layer 2 — Database:** The DB CHECK constraint ensures `validated_by IS NOT NULL` and `validated_at IS NOT NULL` when `status IN ('VALIDATED', 'AVAILABLE')`. A direct SQL UPDATE bypassing the application layer cannot set the status to VALIDATED without these fields.

```sql
CONSTRAINT chk_validated_fields CHECK (
    (status IN ('VALIDATED', 'AVAILABLE') AND validated_by IS NOT NULL AND validated_at IS NOT NULL)
    OR (status NOT IN ('VALIDATED', 'AVAILABLE'))
)
```

---

## 4. Result Visibility Integrity

Results MUST NOT be visible to Doctors or Nurses until `status = AVAILABLE`. This is enforced at the application/API layer:

- `GET /api/lab-requests` with DOCTOR role → returns only requests with `status = AVAILABLE`.
- The event `lab.result.validated.v1` is published only after the VALIDATED → AVAILABLE transition completes. No other mechanism triggers clinical visibility.
- Cross-service: Clinical Service does not mark results as available until it receives the event.

---

## 5. Referential Integrity

| FK | Action on Delete |
|----|----------------|
| `lab_request.test_id → test_catalogue.test_id` | RESTRICT — prevents deleting a test that has lab requests |
| External FKs (`encounter_id`, `patient_id`, `requested_by`, etc.) | Not DB-enforced (cross-schema, SRS-INT-23); validated at API layer on event receipt |

**Soft-delete rule:** When a test catalogue entry is deactivated (`isActive = false`), all historical `lab_request` records referencing that `testId` remain valid and readable. The test name and reference range are still available via JOIN.

---

## 6. Out-of-Range Override Audit (SRS-ERR-06)

When a result outside the reference range is confirmed and validated:

```sql
-- Audit log entry (written to audit service or audit_log table)
INSERT INTO audit_log (
    event_type,
    entity_type,
    entity_id,
    performed_by,
    details,
    created_at
) VALUES (
    'LAB_RESULT_OUT_OF_RANGE_OVERRIDE',
    'lab_request',
    '<labRequestId>',
    '<userId>',
    '{"resultValue":"<value>","refRangeLow":<low>,"refRangeHigh":<high>}',
    NOW()
);
```

This audit record MUST be written in the same transaction as the validation, so an override cannot occur without a corresponding audit trail.

---

## 7. Idempotency (SRS-INT-28)

Lab request creation from the event bus is idempotent:

```
On receiving lab.request.created.v1:
  1. Check if lab_request with labRequestId already exists
  2. If exists → return success without duplicate insert
  3. If not exists → insert new record
```

The `lab_request_id` (UUID, primary key) serves as the idempotency key. The event payload carries the same UUID that the Clinical Service assigned.

---

## 8. Audit Completeness

All writes to `lab_request` that change status or result fields MUST produce a corresponding audit event:

| Event | Trigger |
|-------|---------|
| `SPECIMEN_RECEIVED` | Status → SPECIMEN_RECEIVED |
| `RESULT_ENTERED` | Status → RESULT_PENDING_VALIDATION |
| `RESULT_VALIDATED` | Status → VALIDATED |
| `RESULT_AVAILABLE` | Status → AVAILABLE |
| `REQUEST_CANCELLED` | Status → CANCELLED |
| `LAB_RESULT_OUT_OF_RANGE_OVERRIDE` | Out-of-range result confirmed by reviewer |
| `CATALOGUE_ENTRY_CREATED` | New test catalogue entry |
| `CATALOGUE_ENTRY_UPDATED` | Test catalogue entry modified |
| `CATALOGUE_ENTRY_DEACTIVATED` | `isActive` set to false |
