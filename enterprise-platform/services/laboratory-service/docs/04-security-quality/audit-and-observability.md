# Audit & Observability — Laboratory Management (M4)

> Source: SRS §10 Security; SRS §11 Error Handling (SRS-ERR-08); SRS-BRL-04; SRS-ERR-06

---

## 1. Audit Events

All writes to `lab_request` or `test_catalogue` that change significant state MUST produce an audit event. Audit events are forwarded to the Audit Service and MUST NOT be omitted on error.

### Lab Request Audit Events

| Event Type | Trigger | Key Fields |
|-----------|---------|------------|
| `LAB_REQUEST_RECEIVED` | Status → `SPECIMEN_RECEIVED` | `labRequestId`, `userId`, `specimenReceivedAt` |
| `LAB_RESULT_ENTERED` | Status → `RESULT_PENDING_VALIDATION` | `labRequestId`, `userId`, `enteredAt` |
| `LAB_RESULT_VALIDATED` | Status → `VALIDATED` | `labRequestId`, `validatedBy`, `validatedAt` |
| `LAB_RESULT_AVAILABLE` | Status → `AVAILABLE` | `labRequestId`, `availableAt` |
| `LAB_REQUEST_CANCELLED` | Status → `CANCELLED` | `labRequestId`, `userId`, `cancellationReason`, `cancelledAt` |
| `LAB_RESULT_OUT_OF_RANGE_OVERRIDE` | Out-of-range result acknowledged | `labRequestId`, `userId`, `resultValue`, `refRangeLow`, `refRangeHigh` |

### Test Catalogue Audit Events

| Event Type | Trigger | Key Fields |
|-----------|---------|------------|
| `CATALOGUE_ENTRY_CREATED` | New test entry | `testId`, `testCode`, `testName`, `createdBy` |
| `CATALOGUE_ENTRY_UPDATED` | Test entry updated | `testId`, `changedFields`, `updatedBy` |
| `CATALOGUE_ENTRY_DEACTIVATED` | `isActive` set to false | `testId`, `deactivatedBy` |

---

## 2. Audit Event Schema

```json
{
  "eventId": "uuid",
  "eventType": "LAB_RESULT_VALIDATED",
  "entityType": "lab_request",
  "entityId": "<labRequestId>",
  "performedBy": "<userId>",
  "performedAt": "2024-01-15T12:00:00Z",
  "details": {
    "fromStatus": "RESULT_PENDING_VALIDATION",
    "toStatus": "VALIDATED"
  },
  "ipAddress": "<client IP — optional>",
  "sessionId": "<JWT jti claim — optional>"
}
```

**PHI in audit details:** Only the `LAB_RESULT_OUT_OF_RANGE_OVERRIDE` event includes `resultValue` in `details`. All other audit events use identifiers only. PHI values MUST NOT appear in application logs (SRS-ERR-08), only in the structured audit store.

---

## 3. Out-of-Range Override Audit (SRS-ERR-06)

This event is written **in the same transaction** as the result entry:

```json
{
  "eventType": "LAB_RESULT_OUT_OF_RANGE_OVERRIDE",
  "entityType": "lab_request",
  "entityId": "<labRequestId>",
  "performedBy": "<userId>",
  "performedAt": "<timestamp>",
  "details": {
    "resultValue": "<entered value>",
    "refRangeLow": <low>,
    "refRangeHigh": <high>,
    "unit": "<unit>"
  }
}
```

If the transaction is rolled back, the audit event is also rolled back (not emitted).

---

## 4. Application Logging Standards

### Log Levels

| Level | Use |
|-------|-----|
| `INFO` | Service startup, successful state transitions, event consumed/published |
| `WARN` | Out-of-range result submitted (before acknowledgement); retry attempts |
| `ERROR` | Failed DB write, event publish failure, unexpected exceptions |

### Log Format

Structured JSON logs. Each log entry includes:

```json
{
  "timestamp": "2024-01-15T12:00:00.000Z",
  "level": "INFO",
  "service": "laboratory-service",
  "traceId": "<distributed trace ID>",
  "requestId": "<X-Request-ID header value>",
  "message": "Lab request status updated",
  "labRequestId": "uuid",
  "fromStatus": "RESULT_PENDING_VALIDATION",
  "toStatus": "VALIDATED",
  "userId": "uuid"
}
```

**MUST NOT log:**
- `resultValue`
- `resultFileUrl`
- `clinicalNotes`
- Patient name, date of birth, or any identifying data beyond UUID

---

## 5. Observability Metrics (Recommended)

| Metric | Type | Description |
|--------|------|-------------|
| `lab_requests_total` | Counter | Total lab requests created |
| `lab_requests_by_status` | Gauge | Current count per status |
| `lab_result_validation_duration_seconds` | Histogram | Time from REQUESTED to AVAILABLE |
| `lab_api_response_time_seconds` | Histogram | API latency per endpoint |
| `lab_events_consumed_total` | Counter | `lab.request.created.v1` events processed |
| `lab_events_published_total` | Counter | `lab.result.validated.v1` events emitted |
| `lab_out_of_range_overrides_total` | Counter | Out-of-range results acknowledged |
| `lab_event_consumer_errors_total` | Counter | Event consumption failures |

---

## 6. Distributed Tracing

Each inbound API request and event should carry a `traceId` (or `X-Request-ID`) that propagates through:

1. API Gateway → Laboratory Service
2. Laboratory Service → Event Bus (embedded in event metadata)
3. Laboratory Service → Audit Service

This allows correlation of a single patient workflow across services in logs and audit records.

---

## 7. Health Check Endpoint

```
GET /health
```

**Response `200 OK`:**
```json
{
  "status": "healthy",
  "database": "connected",
  "eventBus": "connected",
  "version": "1.0.0"
}
```

Used by the infrastructure monitoring agent to detect service degradation.
