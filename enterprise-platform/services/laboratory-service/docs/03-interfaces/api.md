# API Endpoints — Laboratory Management (M4)

> Source: SRS §9 Integration Interfaces (INT-LAB-01..04), §8 Functional Requirements

---

## Base URL

```
/api
```

All endpoints require a valid JWT Bearer token in the `Authorization` header.

---

## INT-LAB-01 — Get Lab Worklist

**Endpoint:** `GET /api/lab-requests`  
**Description:** Returns the list of pending lab requests for the laboratory worklist.  
**Required Role:** LABORATORY

### Query Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `status` | string | No | Filter by status value (e.g. `REQUESTED`, `SPECIMEN_RECEIVED`) |
| `urgency` | string | No | Filter by urgency (`ROUTINE`, `URGENT`, `STAT`) |
| `page` | integer | No | Page number (default: 1) |
| `limit` | integer | No | Results per page (default: 20, max: 100) |

### Response `200 OK`

```json
{
  "data": [
    {
      "labRequestId": "uuid",
      "encounterId": "uuid",
      "patientId": "uuid",
      "testId": "uuid",
      "testName": "Full Blood Count",
      "testCode": "FBC",
      "urgency": "URGENT",
      "status": "REQUESTED",
      "requestedAt": "2024-01-15T09:00:00Z",
      "requestedBy": "uuid"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 45
  }
}
```

### Role-based filtering

| Role | Visible statuses |
|------|-----------------|
| LABORATORY | All statuses |
| DOCTOR | AVAILABLE only |
| ADMIN | All statuses (read-only) |

---

## INT-LAB-02 — Update Lab Request Status

**Endpoint:** `PUT /api/lab-requests/{id}/status`  
**Description:** Updates the status of a lab request (specimen receipt, in-progress, etc.).  
**Required Role:** LABORATORY

### Path Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `id` | UUID | Lab request identifier |

### Request Body

```json
{
  "status": "SPECIMEN_RECEIVED",
  "specimenReceivedAt": "2024-01-15T10:30:00Z"
}
```

| Field | Required for transition | Notes |
|-------|------------------------|-------|
| `status` | Always | Must be a valid next state |
| `specimenReceivedAt` | SPECIMEN_RECEIVED | ISO 8601 timestamp |
| `cancellationReason` | CANCELLED | Free text required |

### Response `200 OK`

```json
{
  "labRequestId": "uuid",
  "status": "SPECIMEN_RECEIVED",
  "specimenReceivedAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-15T10:30:05Z"
}
```

### Error Responses

| Code | Reason |
|------|--------|
| `400` | Invalid status transition |
| `403` | Insufficient role |
| `404` | Lab request not found |
| `422` | Invalid status value or missing required fields |

---

## INT-LAB-03 — Enter / Update Lab Result

**Endpoint:** `PUT /api/lab-requests/{id}/result`  
**Description:** Records or updates the test result for a lab request. Transitions status to RESULT_PENDING_VALIDATION.  
**Required Role:** LABORATORY

### Path Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `id` | UUID | Lab request identifier |

### Request Body

```json
{
  "resultValue": "13.5 g/dL",
  "resultFileUrl": "https://storage.internal/reports/lab-report-uuid.pdf",
  "clinicalNotes": "Sample appeared haemolysed. Result within normal range.",
  "outOfRangeAcknowledged": false
}
```

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `resultValue` | string | Yes | PHI — encrypted at rest |
| `resultFileUrl` | string | No | PHI — URL to report file |
| `clinicalNotes` | string | No | PHI — encrypted at rest |
| `outOfRangeAcknowledged` | boolean | Conditional | Required `true` if result outside reference range (SRS-ERR-06) |

### Out-of-Range Flow (SRS-ERR-06)

If `resultValue` falls outside `refRangeLow`/`refRangeHigh` and `outOfRangeAcknowledged` is `false` or absent:

**Response `200 OK` with warning:**

```json
{
  "warning": "RESULT_OUT_OF_RANGE",
  "message": "Result value is outside the expected reference range (Low: 11.5, High: 16.5). Please confirm to proceed.",
  "refRangeLow": 11.5,
  "refRangeHigh": 16.5,
  "resultValue": "18.2 g/dL"
}
```

The client must resubmit with `outOfRangeAcknowledged: true` to proceed. The override is recorded in the audit log.

### Response `200 OK` (success)

```json
{
  "labRequestId": "uuid",
  "status": "RESULT_PENDING_VALIDATION",
  "resultEnteredAt": "2024-01-15T11:00:00Z",
  "updatedAt": "2024-01-15T11:00:05Z"
}
```

---

## INT-LAB-04 — Validate Lab Result

**Endpoint:** `PUT /api/lab-requests/{id}/validate`  
**Description:** Validates the entered result. Enforces SRS-BRL-04 (results not released until validated). Publishes `lab.result.validated.v1` event after AVAILABLE transition.  
**Required Role:** LABORATORY

### Path Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `id` | UUID | Lab request identifier |

### Pre-conditions (enforced by service)

1. Status MUST be `RESULT_PENDING_VALIDATION`
2. Calling user MUST hold LABORATORY role
3. `resultValue` MUST be present

### Request Body

```json
{
  "validationNotes": "Result reviewed and confirmed."
}
```

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `validationNotes` | string | No | Optional notes from reviewer |

### Response `200 OK`

```json
{
  "labRequestId": "uuid",
  "status": "AVAILABLE",
  "validatedBy": "uuid",
  "validatedAt": "2024-01-15T12:00:00Z",
  "updatedAt": "2024-01-15T12:00:05Z"
}
```

### Error Responses

| Code | Reason |
|------|--------|
| `400` | Status not RESULT_PENDING_VALIDATION |
| `403` | Insufficient role (not LABORATORY) |
| `404` | Lab request not found |

---

## Additional Endpoints (inferred from FR-LAB requirements)

### GET /api/lab-requests/{id}

Returns full detail of a single lab request including PHI fields (filtered by role).

**Roles:** LABORATORY (all fields), DOCTOR (AVAILABLE status only, PHI included), ADMIN (metadata only, no PHI)

### GET /api/test-catalogue

Returns active test catalogue entries.

**Query Params:** `isActive` (default: true), `search` (by name or code)  
**Required Role:** LABORATORY, ADMIN, DOCTOR

### POST /api/test-catalogue

Creates a new test catalogue entry.  
**Required Role:** ADMIN

### PUT /api/test-catalogue/{id}

Updates a test catalogue entry.  
**Required Role:** ADMIN

### PUT /api/test-catalogue/{id}/deactivate

Soft-deletes a catalogue entry (sets `isActive = false`).  
**Required Role:** ADMIN

---

## Common Headers

| Header | Required | Description |
|--------|----------|-------------|
| `Authorization` | Yes | `Bearer <JWT>` |
| `Content-Type` | Yes (POST/PUT) | `application/json` |
| `X-Request-ID` | Recommended | Idempotency/tracing header |

## Performance Target

All endpoints: ≤2s response time under 20 concurrent users (NFR-PERF-01).
