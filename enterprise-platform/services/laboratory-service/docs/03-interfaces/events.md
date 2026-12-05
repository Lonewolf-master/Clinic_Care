# Events — Laboratory Management (M4)

> Source: SRS §9 Integration Interfaces, event table; §6.4 Integration Requirements (SRS-INT-28)

---

## Event Architecture

The Laboratory Service participates in the event bus with one consumed event and one published event. All event schemas are versioned (SRS-INT-25).

---

## Consumed Events

### `lab.request.created.v1`

**Produced by:** Clinical Service (FR-CLN-06)  
**Consumed by:** Laboratory Service  
**Purpose:** Creates a new lab request in the laboratory worklist when a doctor orders a test during a clinical encounter.

#### Payload Schema

```json
{
  "eventId": "uuid",
  "eventType": "lab.request.created.v1",
  "occurredAt": "2024-01-15T09:00:00Z",
  "data": {
    "labRequestId": "uuid",
    "encounterId": "uuid",
    "patientId": "uuid",
    "testId": "uuid",
    "testCode": "FBC",
    "urgency": "URGENT",
    "requestedBy": "uuid",
    "requestedAt": "2024-01-15T09:00:00Z",
    "clinicalNotes": "Patient presenting with fatigue. Check for anaemia."
  }
}
```

#### Processing Rules (SRS-INT-28 — Idempotency)

```
On receiving lab.request.created.v1:
  1. Check if lab_request with labRequestId already exists
  2. If exists → acknowledge without duplicate insert (idempotent)
  3. If not exists → insert new lab_request record with status = REQUESTED
  4. Acknowledge event in all cases
```

The `labRequestId` from the event payload becomes the `lab_request_id` primary key. This ensures the Clinical Service and Laboratory Service share the same identifier for the same request.

#### Field Mapping to `lab_request` Table

| Event Field | DB Column | Notes |
|-------------|-----------|-------|
| `labRequestId` | `lab_request_id` | PK — from event |
| `encounterId` | `encounter_id` | External FK |
| `patientId` | `patient_id` | External FK |
| `testId` | `test_id` | FK → `test_catalogue.test_id` |
| `urgency` | `urgency` | Enum coercion |
| `requestedBy` | `requested_by` | External FK (doctor user ID) |
| `requestedAt` | `requested_at` | Timestamp from event |
| `clinicalNotes` | `clinical_notes` | PHI — encrypted at rest |

Initial `status` = `REQUESTED`. All other columns default to NULL or system-generated.

---

## Published Events

### `lab.result.validated.v1`

**Produced by:** Laboratory Service  
**Consumed by:** Notification Service  
**Purpose:** Signals that a lab result has been validated and is now available. Triggers an in-app notification to the requesting doctor (FR-NOT-02).

**Published when:** Status transitions from `VALIDATED` → `AVAILABLE`.

#### Payload Schema

```json
{
  "eventId": "uuid",
  "eventType": "lab.result.validated.v1",
  "occurredAt": "2024-01-15T12:00:00Z",
  "data": {
    "labRequestId": "uuid",
    "encounterId": "uuid",
    "patientId": "uuid",
    "testId": "uuid",
    "testName": "Full Blood Count",
    "requestedBy": "uuid",
    "validatedAt": "2024-01-15T12:00:00Z",
    "validatedBy": "uuid"
  }
}
```

**PHI Minimisation:** The result value (`resultValue`), report URL, and clinical notes are intentionally EXCLUDED from the event payload. The Notification Service receives only identifiers and metadata sufficient to send a notification. The doctor retrieves the actual result via the Lab API (`GET /api/lab-requests/{id}`) after navigating to the clinical encounter.

#### Downstream Processing

The Notification Service consumes this event and sends an in-app notification to the doctor identified by `requestedBy`:

> *"Lab result for [testName] is now available."*

---

## Event Schema Versioning (SRS-INT-25)

All events carry the version in the `eventType` field (`.v1`, `.v2`, etc.). The Laboratory Service:

1. Publishes only the current version of `lab.result.validated.v1`.
2. Consumes only `lab.request.created.v1`. If the Clinical Service publishes a `.v2`, the Laboratory Service must be updated before the Clinical Service deploys.
3. Breaking changes require a new event version; additive fields are non-breaking.

---

## Event Summary Table

| Direction | Event | Producer | Consumer | Trigger |
|-----------|-------|----------|----------|---------|
| Inbound | `lab.request.created.v1` | Clinical Service | Laboratory Service | Doctor orders test (FR-CLN-06) |
| Outbound | `lab.result.validated.v1` | Laboratory Service | Notification Service; Clinical Service (`CLINICAL_SVC_URL`, FR-CLN-08) | Result validated → AVAILABLE |
