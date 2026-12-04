# Data Model — Clinical/EMR Service (M3)

> Source: SRS §8.4 (Encounter Entity), §8.5 (Prescription Entity), §4.3 FR-CLN-04

---

## Entities

### Encounter (SRS §8.4)

The central entity. Represents one clinical consultation session for a patient.

| Field | Type | Length | Mandatory | Default | Validation | Sensitive |
|---|---|---|---|---|---|---|
| `encounterId` | UUID | 36 | Yes | Generated | UUID v4 | No |
| `patientId` | UUID | 36 | Yes | — | FK → Patient Service | No |
| `doctorId` | UUID | 36 | Yes | — | FK → User (Doctor role) | No |
| `appointmentId` | UUID | 36 | No | NULL | FK → Appointment if appt-based | No |
| `encounterType` | Enum | — | Yes | `OPD` | `OPD`, `ANC`, `EMERGENCY`, `FOLLOW_UP`, `PROCEDURE` | No |
| `startedAt` | DateTime | — | Yes | Now | ISO 8601 | No |
| `finalizedAt` | DateTime | — | No | NULL | Set on finalise action | No |
| `status` | Enum | — | Yes | `OPEN` | `OPEN`, `FINALIZED` | No |
| `soapSubjective` | Text | 4000 | No | NULL | Free text | **Yes** |
| `soapObjective` | Text | 4000 | No | NULL | Free text | **Yes** |
| `soapAssessment` | Text | 4000 | No | NULL | Must include ≥1 ICD-10 code on finalise | **Yes** |
| `soapPlan` | Text | 4000 | No | NULL | Free text | **Yes** |
| `finalizedBy` | UUID | 36 | No | NULL | FK → User | No |

---

### VitalSigns

Vital signs recorded per encounter. Multiple entries per encounter are allowed.

| Field | Type | Mandatory | Notes |
|---|---|---|---|
| `vitalSignsId` | UUID | Yes | PK |
| `encounterId` | UUID | Yes | FK → Encounter |
| `temperature` | Decimal | No | °C |
| `bpSystolic` | Integer | No | mmHg |
| `bpDiastolic` | Integer | No | mmHg |
| `pulseRate` | Integer | No | bpm |
| `respiratoryRate` | Integer | No | breaths/min |
| `o2Saturation` | Decimal | No | % |
| `weightKg` | Decimal | No | kg |
| `heightCm` | Decimal | No | cm |
| `bmi` | Decimal | No | Computed: `weight / (height/100)²` |
| `recordedAt` | DateTime | Yes | ISO 8601 timestamp of measurement |
| `recordedBy` | UUID | Yes | FK → User |

---

### Diagnosis

ICD-10 diagnoses recorded against an encounter. One must be primary.

| Field | Type | Mandatory | Notes |
|---|---|---|---|
| `diagnosisId` | UUID | Yes | PK |
| `encounterId` | UUID | Yes | FK → Encounter |
| `icd10Code` | VARCHAR(10) | Yes | e.g., `J18.9` |
| `icd10Description` | VARCHAR(255) | Yes | From bundled catalogue |
| `isPrimary` | Boolean | Yes | Exactly one per encounter must be `true` |
| `recordedAt` | DateTime | Yes | Timestamp |
| `recordedBy` | UUID | Yes | FK → User |

---

### Prescription (SRS §8.5)

| Field | Type | Mandatory | Notes |
|---|---|---|---|
| `prescriptionId` | UUID | Yes | PK |
| `encounterId` | UUID | Yes | FK → Encounter |
| `patientId` | UUID | Yes | FK → Patient |
| `prescribedBy` | UUID | Yes | FK → User (Doctor role) |
| `prescribedAt` | DateTime | Yes | ISO 8601 |
| `items` | JSON Array | Yes | `[{drugId, drugName, dosage, frequency, duration, route, notes}]` |
| `status` | Enum | Yes | `PENDING`, `DISPENSED`, `PARTIALLY_DISPENSED`, `CANCELLED` — owned by Pharmacy |

---

### LabRequest

| Field | Type | Mandatory | Notes |
|---|---|---|---|
| `labRequestId` | UUID | Yes | PK |
| `encounterId` | UUID | Yes | FK → Encounter |
| `patientId` | UUID | Yes | FK → Patient |
| `requestedBy` | UUID | Yes | FK → User (Doctor role) |
| `requestedAt` | DateTime | Yes | ISO 8601 |
| `testName` | VARCHAR(255) | Yes | — |
| `clinicalNotes` | Text | No | Context for laboratory |
| `status` | Enum | Yes | Owned by Laboratory Service |

---

### Referral

| Field | Type | Mandatory | Notes |
|---|---|---|---|
| `referralId` | UUID | Yes | PK |
| `encounterId` | UUID | Yes | FK → Encounter |
| `referredTo` | VARCHAR(255) | Yes | Department name or external provider |
| `reason` | Text | Yes | — |
| `urgency` | Enum | Yes | `ROUTINE`, `URGENT`, `EMERGENCY` |
| `notes` | Text | No | — |
| `createdAt` | DateTime | Yes | ISO 8601 |
| `createdBy` | UUID | Yes | FK → User |

---

## Entity Relationship Diagram (text)

```
Patient (external)
  │  1
  │  ├── Encounter (1..*)
  │                │
  │                ├── VitalSigns (0..*)
  │                ├── Diagnosis  (1..*)  [1 isPrimary]
  │                ├── Prescription (0..*)
  │                │     └── items[]  (JSON array)
  │                ├── LabRequest (0..*)
  │                └── Referral (0..*)
  │
User (external)
  │  1 (Doctor)
  └── Encounter.doctorId
      Encounter.finalizedBy
      VitalSigns.recordedBy
      Prescription.prescribedBy
      LabRequest.requestedBy
      Referral.createdBy
```

---

## ICD-10 Catalogue (read-only, bundled)

Not a database table in `clinical_db`. Stored as a read-only SQLite file or JSON bundle shipped with the application binary.

| Field | Notes |
|---|---|
| `code` | e.g., `J18.9` |
| `description` | e.g., `Pneumonia, unspecified` |

Search: prefix match on `code` OR full-text match on `description`. Offline-capable by design.
