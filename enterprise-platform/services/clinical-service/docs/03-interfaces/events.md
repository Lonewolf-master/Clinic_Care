# Events — Clinical/EMR Service (M3)

> Source: SRS §4.3 FR-CLN-05, FR-CLN-06, FR-CLN-08; SRS-INT-22, SRS-INT-25..29

---

## Overview

| Direction | Event Type | Consumer |
|---|---|---|
| **Published** | `prescription.created.v1` | Pharmacy Service (M5) |
| **Published** | `lab.request.created.v1` | Laboratory Service (M4) |
| **Consumed** | `lab.result.validated.v1` | (via Notification Service → Doctor alert) |

---

## Published Events

### `prescription.created.v1`

**Trigger:** Doctor saves a prescription via `POST /api/v1/encounters/{id}/prescriptions`  
**Consumer:** Pharmacy Service  
**Delivery:** At-least-once (SRS-INT-27); consumer must be idempotent (SRS-INT-28)

**Implemented (batch 2):** items carry a formulary `drugId` (required by pharmacy-svc). No `patientName` is sent: clinical-svc stores only the patient id (OD-CLN-006); pharmacy-svc accepts the event without it (OD-PHA-007). In the outbox the payload is sealed with the PHI key and opened by the dispatcher just before delivery, so clinical text is never stored in clear there.

#### Payload Schema

```json
{
  "eventType": "prescription.created.v1",
  "eventId": "uuid",
  "occurredAt": "2024-03-15T09:30:00Z",
  "correlationId": "uuid",
  "data": {
    "prescriptionId": "uuid",
    "encounterId": "uuid",
    "patientId": "uuid",
    "prescribedBy": "uuid",
    "prescribedAt": "2024-03-15T09:30:00Z",
    "items": [
      {
        "drugId": "uuid | null",
        "drugName": "Amoxicillin",
        "dosage": "500mg",
        "frequency": "TID",
        "duration": "7 days",
        "route": "oral",
        "notes": "Take with food"
      }
    ]
  }
}
```

| Field | Description |
|---|---|
| `eventId` | Unique event ID; Pharmacy Service uses for idempotency check |
| `correlationId` | Matches `X-Correlation-ID` from the originating HTTP request |
| `data.prescriptionId` | PK of the new prescription record |
| `data.items` | Full prescription items — only data the Pharmacy needs (SRS-INT-26) |

**Processing rule:** Pharmacy Service stores `eventId` and skips re-processing if already seen.

---

### `lab.request.created.v1`

**Trigger:** Doctor saves a lab request via `POST /api/v1/encounters/{id}/lab-requests`  
**Consumer:** Laboratory Service  
**Delivery:** At-least-once; consumer must be idempotent

#### Payload Schema

```json
{
  "eventType": "lab.request.created.v1",
  "eventId": "uuid",
  "occurredAt": "2024-03-15T09:45:00Z",
  "correlationId": "uuid",
  "data": {
    "labRequestId": "uuid",
    "encounterId": "uuid",
    "patientId": "uuid",
    "requestedBy": "uuid",
    "requestedAt": "2024-03-15T09:45:00Z",
    "testName": "Full Blood Count",
    "clinicalNotes": "Suspected anaemia"
  }
}
```

**Processing rule:** Laboratory Service deduplicates by `eventId`.

---

## Consumed Events

### `lab.result.validated.v1`

**Publisher:** Laboratory Service (M4)  
**Relay:** Notification Service (relays to Doctor as in-app alert, FR-NOT-02)  
**Effect on M3:** Lab result becomes visible in encounter view when `status = AVAILABLE`

#### Expected Payload (from Laboratory Service)

```json
{
  "eventType": "lab.result.validated.v1",
  "eventId": "uuid",
  "occurredAt": "2024-03-15T14:00:00Z",
  "data": {
    "labRequestId": "uuid",
    "encounterId": "uuid",
    "patientId": "uuid",
    "requestedBy": "uuid",
    "testName": "Full Blood Count",
    "resultSummary": "Hb 9.2 g/dL — Low",
    "status": "AVAILABLE",
    "resultAvailableAt": "2024-03-15T14:00:00Z"
  }
}
```

**Implemented (batch 2):** laboratory-svc POSTs the event to `POST /api/v1/internal/events` (`X-Internal-Token`) when `CLINICAL_SVC_URL` is set. clinical-svc reads only `labRequestId`, `validatedAt` (or `resultAvailableAt`) and `validatedBy`; result values stay in laboratory-svc. Applied once per `eventId` (`processed_events`); an unknown or already AVAILABLE lab request is acknowledged with `applied: false` so the producer stops retrying. Works on finalized encounters.

**M3 handling:**
1. On receiving this event, the Clinical/EMR Service marks the linked `lab_request` as `AVAILABLE`.
2. The Notification Service (triggered by the same event) sends the Doctor an in-app alert referencing the `encounterId`.
3. When the Doctor loads the encounter, results with `status = AVAILABLE` are displayed (FR-CLN-08).

---

## Event Bus Rules (SRS-INT-22..29)

| Rule | Requirement |
|---|---|
| SRS-INT-25 | Each event has a unique type identifier with versioned schema |
| SRS-INT-26 | Payloads contain only data the consumer requires (PHI minimisation) |
| SRS-INT-27 | At-least-once delivery |
| SRS-INT-28 | All consumers are idempotent (deduplicate on `eventId`) |
| SRS-INT-29 | Failed events after retry → dead-letter queue |

## Event Versioning

Schema changes to an event type follow the pattern:
- **Non-breaking addition** (new optional field): increment minor version (`v1.1`, `v1.2`).
- **Breaking change** (renamed/removed field): increment major version (`v2`), run old and new consumers in parallel during transition.
