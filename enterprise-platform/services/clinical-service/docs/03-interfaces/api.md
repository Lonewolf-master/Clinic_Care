# API — Clinical/EMR Service (M3)

> Source: SRS §7 INT-CLN-01..04, SRS-INT-11..13

Base URL: `/api/v1`  
Auth: JWT Bearer token (SRS-INT-12)  
Response envelope: `{success, data, error, meta}` (SRS-INT-11)

---

## Common Headers

| Header | Required | Description |
|---|---|---|
| `Authorization` | Yes | `Bearer <jwt>` |
| `X-Correlation-ID` | Yes | UUID for distributed tracing (SRS-INT-24) |
| `Content-Type` | Yes (write) | `application/json` |

---

## INT-CLN-01 — Create Encounter

**POST** `/api/v1/encounters`  
**Role:** DOCTOR

### Request Body

```json
{
  "patientId": "uuid",
  "encounterType": "OPD",
  "appointmentId": "uuid | null"
}
```

| Field | Type | Required | Values |
|---|---|---|---|
| `patientId` | UUID | Yes | Active patient |
| `encounterType` | Enum | Yes | `OPD`, `ANC`, `EMERGENCY`, `FOLLOW_UP`, `PROCEDURE` |
| `appointmentId` | UUID | No | Existing appointment |

### Response 201

```json
{
  "success": true,
  "data": {
    "encounterId": "uuid",
    "patientId": "uuid",
    "doctorId": "uuid",
    "appointmentId": null,
    "encounterType": "OPD",
    "status": "OPEN",
    "startedAt": "2024-03-15T08:30:00Z"
  }
}
```

### Error Responses

| HTTP | Code | Reason |
|---|---|---|
| 422 | `PATIENT_NOT_ACTIVE` | Patient does not exist or is inactive (SRS-BRL-02) |
| 400 | `VALIDATION_ERROR` | Invalid `encounterType` or missing required field |
| 403 | `FORBIDDEN` | Caller is not DOCTOR role |

---

## INT-CLN-02 — Save SOAP Note

**PUT** `/api/v1/encounters/{encounterId}/soap`  
**Role:** DOCTOR

### Request Body

```json
{
  "soapSubjective": "Patient presents with...",
  "soapObjective": "Examination findings...",
  "soapAssessment": "J18.9 — Pneumonia unspecified...",
  "soapPlan": "Prescribe amoxicillin..."
}
```

| Field | Type | Required | Max length |
|---|---|---|---|
| `soapSubjective` | Text | No | 4 000 chars |
| `soapObjective` | Text | No | 4 000 chars |
| `soapAssessment` | Text | No | 4 000 chars |
| `soapPlan` | Text | No | 4 000 chars |

### Response 200

```json
{
  "success": true,
  "data": {
    "encounterId": "uuid",
    "status": "OPEN",
    "updatedAt": "2024-03-15T09:15:00Z"
  }
}
```

### Error Responses

| HTTP | Code | Reason |
|---|---|---|
| 409 | `ENCOUNTER_FINALIZED` | Encounter is `FINALIZED` (SRS-BRL-03) |
| 400 | `VALIDATION_ERROR` | Field exceeds 4 000 characters |
| 404 | `ENCOUNTER_NOT_FOUND` | Encounter does not exist |
| 403 | `FORBIDDEN` | Caller is not DOCTOR role |

---

## INT-CLN-03 — Create Prescription

**POST** `/api/v1/encounters/{encounterId}/prescriptions`  
**Role:** DOCTOR

### Request Body

```json
{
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
```

| Field | Required | Notes |
|---|---|---|
| `items` | Yes | Array, min 1 item |
| `items[].drugName` | Yes | — |
| `items[].dosage` | Yes | — |
| `items[].frequency` | Yes | — |
| `items[].duration` | Yes | — |
| `items[].route` | Yes | — |
| `items[].drugId` | No | Reference to formulary |
| `items[].notes` | No | Free text |

### Response 201

```json
{
  "success": true,
  "data": {
    "prescriptionId": "uuid",
    "encounterId": "uuid",
    "patientId": "uuid",
    "prescribedBy": "uuid",
    "prescribedAt": "2024-03-15T09:30:00Z",
    "status": "PENDING",
    "items": [...]
  }
}
```

**Side-effect:** Publishes `prescription.created.v1` event to the event bus.

### Error Responses

| HTTP | Code | Reason |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Missing required item fields or empty items array |
| 404 | `ENCOUNTER_NOT_FOUND` | — |
| 403 | `FORBIDDEN` | Caller is not DOCTOR role |

---

## INT-CLN-04 — Create Lab Request

**POST** `/api/v1/encounters/{encounterId}/lab-requests`  
**Role:** DOCTOR

### Request Body

```json
{
  "testName": "Full Blood Count",
  "clinicalNotes": "Suspected anaemia"
}
```

| Field | Required | Notes |
|---|---|---|
| `testName` | Yes | — |
| `clinicalNotes` | No | Context for laboratory |

### Response 201

```json
{
  "success": true,
  "data": {
    "labRequestId": "uuid",
    "encounterId": "uuid",
    "patientId": "uuid",
    "requestedBy": "uuid",
    "requestedAt": "2024-03-15T09:45:00Z",
    "testName": "Full Blood Count",
    "clinicalNotes": "Suspected anaemia",
    "status": "PENDING"
  }
}
```

**Side-effect:** Publishes `lab.request.created.v1` event to the event bus.

### Error Responses

| HTTP | Code | Reason |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Missing `testName` |
| 404 | `ENCOUNTER_NOT_FOUND` | — |
| 403 | `FORBIDDEN` | Caller is not DOCTOR role |

---

## Additional Endpoints (derived from FR-CLN-xx)

### GET `/api/v1/encounters/{encounterId}` — Get Encounter

Returns encounter with linked SOAP, diagnoses, vital signs, prescriptions, lab requests (AVAILABLE results only), and referrals.  
**Role:** DOCTOR, NURSE, ADMIN

### POST `/api/v1/encounters/{encounterId}/finalise` — Finalise Encounter

**Role:** DOCTOR  
**Body:** `{}`  
Pre-condition: `soapAssessment` has ≥1 ICD-10 code.  
Returns 200 `{status: "FINALIZED", finalizedAt, finalizedBy}` or 422 `ASSESSMENT_MISSING_DIAGNOSIS`.

### POST `/api/v1/encounters/{encounterId}/unlock` — Unlock Encounter (Admin)

**Role:** ADMIN  
**Body:** `{"unlockReason": "string (required)"}`  
Returns 200 `{status: "OPEN"}` or 400 if reason is empty.

### GET `/api/v1/icd10/search?q={prefix}&limit={n}` — ICD-10 Search

**Role:** DOCTOR  
Offline-capable (bundled catalogue).  
Returns `[{code, description}]` up to `limit` results (default 10).

### POST `/api/v1/encounters/{encounterId}/vitals` — Record Vital Signs

**Role:** DOCTOR, NURSE  
Stores a new vital-signs record for the encounter.

### POST `/api/v1/encounters/{encounterId}/diagnoses` — Add Diagnosis

**Role:** DOCTOR  
Body: `{icd10Code, icd10Description, isPrimary}`.

### POST `/api/v1/encounters/{encounterId}/referrals` — Create Referral

**Role:** DOCTOR

---

## Performance Target

All endpoints: ≤ 2 s response time under 20 concurrent users (NFR-PERF-01).
