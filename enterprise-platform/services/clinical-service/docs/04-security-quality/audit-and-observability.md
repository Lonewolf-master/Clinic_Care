# Audit & Observability — Clinical/EMR Service (M3)

> Source: SRS §4.3, SRS-INT-17, SRS-BRL-03

---

## Audit Events

All state-changing operations on clinical data produce an immutable audit entry. Audit records are **append-only** and stored separately from application data.

### Audit Event Types

| Event Type | Trigger | Required Fields |
|---|---|---|
| `encounter.created` | Doctor creates new encounter | `encounterId`, `patientId`, `doctorId`, `encounterType`, `timestamp` |
| `encounter.soap.updated` | Doctor saves SOAP sections | `encounterId`, `userId`, `sectionsUpdated[]`, `timestamp` |
| `encounter.vitals.recorded` | Vital signs saved | `encounterId`, `vitalSignsId`, `recordedBy`, `timestamp` |
| `encounter.diagnosis.added` | Diagnosis attached | `encounterId`, `diagnosisId`, `icd10Code`, `isPrimary`, `recordedBy`, `timestamp` |
| `encounter.prescription.created` | Prescription saved | `encounterId`, `prescriptionId`, `prescribedBy`, `timestamp` |
| `encounter.lab_request.created` | Lab request saved | `encounterId`, `labRequestId`, `testName`, `requestedBy`, `timestamp` |
| `encounter.referral.created` | Referral saved | `encounterId`, `referralId`, `referredTo`, `createdBy`, `timestamp` |
| `encounter.finalized` | Doctor finalises encounter | `encounterId`, `finalizedBy`, `finalizedAt`, `timestamp` |
| `encounter.unlocked` | Admin unlocks encounter | `encounterId`, `unlockedBy`, `unlockReason`, `timestamp` |

### Audit Event JSON Schema

```json
{
  "auditEventId": "uuid",
  "eventType": "encounter.unlocked",
  "occurredAt": "2024-03-15T14:00:00Z",
  "correlationId": "uuid",
  "actor": {
    "userId": "uuid",
    "role": "ADMIN"
  },
  "resource": {
    "resourceType": "encounter",
    "resourceId": "uuid"
  },
  "details": {
    "unlockReason": "Incorrect ICD-10 code entered at finalisation",
    "previousStatus": "FINALIZED"
  }
}
```

**PHI exclusion:** SOAP note content, patient names, and diagnosis descriptions are **never included in audit events**. Only IDs, action types, and metadata are logged.

---

## Structured Application Logs

Log format: JSON (structured), one entry per line.

```json
{
  "level": "info",
  "timestamp": "2024-03-15T09:30:00Z",
  "correlationId": "uuid",
  "service": "clinical-emr-service",
  "message": "Encounter finalised",
  "encounterId": "uuid",
  "userId": "uuid",
  "durationMs": 142
}
```

### Log Level Guide

| Level | When to use |
|---|---|
| `error` | Unhandled exceptions, DB connection failures, event publish failures |
| `warn` | Retried operations, slow DB queries (> 500 ms), validation failures |
| `info` | Encounter created, finalized, unlocked; prescription/lab request created |
| `debug` | RBAC checks, SQL queries (dev/staging only; never in production) |

**Never log at any level:** PHI field values (SOAP content), passwords, JWT tokens, encryption keys.

---

## Observability Metrics

| Metric Name | Type | Description |
|---|---|---|
| `encounter_created_total` | Counter | Total encounters created |
| `encounter_finalized_total` | Counter | Total encounters finalized |
| `encounter_unlocked_total` | Counter | Total admin unlocks (monitor for misuse) |
| `prescription_created_total` | Counter | Total prescriptions created |
| `lab_request_created_total` | Counter | Total lab requests created |
| `api_request_duration_ms` | Histogram | API response time by endpoint |
| `event_publish_failures_total` | Counter | Failed event-bus publishes (by event type) |
| `offline_sync_operations_total` | Counter | Offline sync operations processed |
| `offline_sync_conflict_total` | Counter | Conflicts requiring manual resolution |

---

## Distributed Tracing

- Every HTTP request includes `X-Correlation-ID` (SRS-INT-24).
- Correlation ID is propagated to all outbound service calls and event payloads.
- Correlation ID is included in every structured log entry and audit event.
- Used to trace a single patient encounter flow across Clinical, Pharmacy, Laboratory, and Notification services.

---

## Health Check Endpoint

```
GET /api/v1/health

Response 200:
{
  "status": "healthy",
  "timestamp": "2024-03-15T09:00:00Z",
  "checks": {
    "database": "ok",
    "eventBus": "ok",
    "icd10Catalogue": "ok"
  }
}

Response 503 (degraded):
{
  "status": "unhealthy",
  "checks": {
    "database": "error: connection refused",
    "eventBus": "ok",
    "icd10Catalogue": "ok"
  }
}
```
