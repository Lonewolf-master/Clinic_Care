# Validation & Errors — Clinical/EMR Service (M3)

> Source: SRS §4.3, §8.4, §8.5, SRS-INT-11

---

## Validation Rules by Entity

### Encounter (FR-CLN-01)

| Field | Rule |
|---|---|
| `patientId` | Required; must resolve to an active patient (SRS-BRL-02) |
| `encounterType` | Required; enum: `OPD`, `ANC`, `EMERGENCY`, `FOLLOW_UP`, `PROCEDURE` |
| `appointmentId` | Optional; if provided, must resolve to an existing appointment |

### SOAP Notes (FR-CLN-02)

| Field | Rule |
|---|---|
| `soapSubjective` | Optional; max 4 000 characters |
| `soapObjective` | Optional; max 4 000 characters |
| `soapAssessment` | Optional during save; must include ≥1 valid ICD-10 code at finalise |
| `soapPlan` | Optional; max 4 000 characters |
| Encounter status | Must be `OPEN`; reject with 409 if `FINALIZED` |

### Vital Signs (FR-CLN-04)

| Field | Rule |
|---|---|
| `temperature` | Optional; numeric, positive |
| `bpSystolic` | Optional; integer, 1–300 mmHg |
| `bpDiastolic` | Optional; integer, 1–200 mmHg |
| `pulseRate` | Optional; integer, 1–300 bpm |
| `respiratoryRate` | Optional; integer, 1–100 breaths/min |
| `o2Saturation` | Optional; numeric, 0–100% |
| `weightKg` | Optional; numeric, > 0 |
| `heightCm` | Optional; numeric, > 0 |
| `bmi` | Computed server-side; not accepted from client |
| `encounterId` | Must reference an existing encounter |

### Prescription (FR-CLN-05)

| Field | Rule |
|---|---|
| `items` | Required; non-empty array |
| `items[].drugName` | Required; non-empty string |
| `items[].dosage` | Required; non-empty string |
| `items[].frequency` | Required; non-empty string |
| `items[].duration` | Required; non-empty string |
| `items[].route` | Required; non-empty string |
| `items[].notes` | Optional |

### Lab Request (FR-CLN-06)

| Field | Rule |
|---|---|
| `testName` | Required; non-empty string |
| `clinicalNotes` | Optional |

### Referral (FR-CLN-07)

| Field | Rule |
|---|---|
| `referredTo` | Required |
| `reason` | Required |
| `urgency` | Required; enum: `ROUTINE`, `URGENT`, `EMERGENCY` |
| `notes` | Optional |

### Finalise (FR-CLN-09)

| Condition | Rule |
|---|---|
| Encounter status | Must be `OPEN` |
| `soapAssessment` | Must contain ≥1 valid ICD-10 code |

### Admin Unlock (FR-CLN-09)

| Field | Rule |
|---|---|
| `unlockReason` | Required; non-empty string |

---

## HTTP Error Codes

| HTTP | Error Code | Meaning |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Missing required field, invalid format, enum mismatch, length exceeded |
| 401 | `UNAUTHORIZED` | Missing or invalid JWT token |
| 403 | `FORBIDDEN` | Valid JWT but insufficient role |
| 404 | `ENCOUNTER_NOT_FOUND` | Encounter does not exist |
| 409 | `ENCOUNTER_FINALIZED` | Attempt to modify a finalised encounter (SRS-BRL-03) |
| 422 | `PATIENT_NOT_ACTIVE` | Patient does not exist or is inactive (SRS-BRL-02) |
| 422 | `ASSESSMENT_MISSING_DIAGNOSIS` | Finalise attempted with no ICD-10 in Assessment |
| 422 | `UNLOCK_REASON_REQUIRED` | Admin unlock with empty reason |
| 503 | `DEPENDENCY_UNAVAILABLE` | Patient Service or other required dependency unreachable |

---

## Standard Error Response Format (SRS-INT-11)

```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "ENCOUNTER_FINALIZED",
    "message": "Cannot modify SOAP notes on a finalised encounter.",
    "fields": null
  },
  "meta": {
    "correlationId": "uuid",
    "timestamp": "2024-03-15T09:30:00Z"
  }
}
```

For field-level validation errors (`VALIDATION_ERROR`):

```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed.",
    "fields": [
      {"field": "soapAssessment", "message": "Exceeds maximum length of 4000 characters"},
      {"field": "encounterType", "message": "Must be one of: OPD, ANC, EMERGENCY, FOLLOW_UP, PROCEDURE"}
    ]
  }
}
```

---

## PHI in Error Responses

PHI field values (SOAP content, patient-identifiable data beyond IDs) are **never included in error messages or error response bodies**.

✅ `{"message": "SOAP assessment field exceeds 4000 characters"}`  
❌ `{"message": "Field value 'Patient said he has...' is too long"}`
