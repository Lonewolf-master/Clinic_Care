# Validation & Errors — Laboratory Management (M4)

> Source: SRS §11 Error Handling (SRS-ERR-06, SRS-ERR-08); SRS §8 Functional Requirements

---

## 1. Input Validation Rules

### Lab Request Status Updates

| Field | Validation |
|-------|-----------|
| `status` | Must be a recognised enum value; must be a valid next state from current status |
| `specimenReceivedAt` | Required when transitioning to `SPECIMEN_RECEIVED`; must be a valid ISO 8601 timestamp; must not be in the future |
| `cancellationReason` | Required (non-empty string) when transitioning to `CANCELLED` |

### Result Entry

| Field | Validation |
|-------|-----------|
| `resultValue` | Required; non-empty string; max 500 chars |
| `resultFileUrl` | Optional; must be a valid URL if provided; max 2048 chars |
| `clinicalNotes` | Optional; max 2000 chars |
| `outOfRangeAcknowledged` | Required `true` when result is outside reference range |

### Test Catalogue (Admin)

| Field | Validation |
|-------|-----------|
| `testCode` | Required; unique; uppercase alphanumeric + hyphens; max 20 chars |
| `testName` | Required; non-empty; max 255 chars |
| `refRangeLow` | Optional numeric; must be < `refRangeHigh` if both provided |
| `refRangeHigh` | Optional numeric; must be > `refRangeLow` if both provided |
| `unit` | Optional; max 50 chars |
| `sampleType` | Optional; max 100 chars |

---

## 2. Out-of-Range Result Handling (SRS-ERR-06)

When a result value is submitted outside the reference range:

### Step 1 — Warning returned to client

```json
HTTP 200 OK
{
  "warning": "RESULT_OUT_OF_RANGE",
  "message": "Result value is outside the expected reference range (Low: 11.5, High: 16.5). Please confirm to proceed.",
  "refRangeLow": 11.5,
  "refRangeHigh": 16.5,
  "resultValue": "18.2 g/dL"
}
```

The status is NOT advanced. The UI must display this warning and require explicit confirmation.

### Step 2 — Resubmit with acknowledgement

```json
PUT /api/lab-requests/{id}/result
{
  "resultValue": "18.2 g/dL",
  "outOfRangeAcknowledged": true
}
```

### Step 3 — Override recorded in audit log

```json
{
  "eventType": "LAB_RESULT_OUT_OF_RANGE_OVERRIDE",
  "entityType": "lab_request",
  "entityId": "<labRequestId>",
  "performedBy": "<userId>",
  "details": {
    "resultValue": "<value>",
    "refRangeLow": <low>,
    "refRangeHigh": <high>
  },
  "createdAt": "<timestamp>"
}
```

**Note:** `resultValue` in the audit log detail is an exception — it is stored in the audit log but MUST NOT appear in application logs or error messages returned to the client (SRS-ERR-08).

---

## 3. Standard HTTP Error Codes

| Code | Meaning | When Used |
|------|---------|-----------|
| `400 Bad Request` | Malformed request or invalid status transition | Invalid JSON; impossible status jump |
| `401 Unauthorized` | Missing or expired JWT | No `Authorization` header; expired token |
| `403 Forbidden` | Insufficient role | DOCTOR attempting to enter a result; LABORATORY attempting ADMIN-only operations |
| `404 Not Found` | Resource does not exist | Unknown `labRequestId` or `testId` |
| `409 Conflict` | Duplicate creation | Idempotency conflict (rare edge case) |
| `422 Unprocessable Entity` | Validation failure | Missing required field; ref range inversion |
| `500 Internal Server Error` | Unexpected server error | Should not expose stack traces or PHI |

---

## 4. Error Response Format

All error responses follow a consistent structure:

```json
{
  "error": {
    "code": "INVALID_STATUS_TRANSITION",
    "message": "Cannot transition from AVAILABLE to IN_PROGRESS.",
    "field": "status"
  }
}
```

| Field | Description |
|-------|-------------|
| `code` | Machine-readable error code (uppercase snake_case) |
| `message` | Human-readable explanation; MUST NOT contain PHI |
| `field` | Optional; identifies the specific field that failed validation |

---

## 5. Error Codes Reference

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `INVALID_STATUS_TRANSITION` | 400 | The requested status change is not permitted |
| `MISSING_REQUIRED_FIELD` | 422 | A required field was absent |
| `RESULT_NOT_PRESENT` | 400 | Validation attempted without a result entered |
| `RESULT_OUT_OF_RANGE` | 200 (warning) | Result outside reference range; acknowledgement required |
| `INVALID_REF_RANGE` | 422 | `refRangeLow` ≥ `refRangeHigh` |
| `DUPLICATE_TEST_CODE` | 409 | Test code already exists in catalogue |
| `INSUFFICIENT_ROLE` | 403 | User role does not permit this action |
| `RESOURCE_NOT_FOUND` | 404 | Entity not found |
| `CANCELLATION_REASON_REQUIRED` | 422 | Cancellation attempted without reason |

---

## 6. PHI in Errors (SRS-ERR-08)

**MUST NOT** include in error responses or server logs:
- `resultValue`
- `resultFileUrl`
- `clinicalNotes`
- Patient name, date of birth, or any identifying information

Error messages reference entities by UUID only.
