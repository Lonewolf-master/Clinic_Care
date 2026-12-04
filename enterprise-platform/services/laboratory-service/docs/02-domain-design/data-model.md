# Data Model — Laboratory Management (M4)

## Entity Relationship Diagram

```
  ┌─────────────────────────────────────────────────────┐
  │  External (owned by other services — referenced     │
  │  by FK but NOT stored in lab_db schema)             │
  │                                                     │
  │  Patient { patientId }                              │
  │  Encounter { encounterId }                          │
  │  User { userId }  (requestedBy, validatedBy,        │
  │                    collectorId, labTechnicianId)     │
  └───────────────────────────────┬─────────────────────┘
                                  │ FK references (no cross-DB joins — SRS-INT-23)
                                  │
  lab_db schema                   │
  ┌─────────────────────┐         │
  │   test_catalogue    │◄────────┤
  │─────────────────────│         │
  │ testId (PK)         │         │
  │ testCode (UNIQUE)   │         │
  │ testName            │         │
  │ specimenType        │  1      │
  │ turnaroundTime      ├─────────┼──┐
  │ referenceRangeLow   │         │  │
  │ referenceRangeHigh  │         │  │ N
  │ referenceRangeUnit  │         │  ▼
  │ referenceRangeBySex │  ┌──────────────────────────┐
  │ referenceRangeByAge │  │      lab_request          │
  │ isActive            │  │──────────────────────────│
  └─────────────────────┘  │ labRequestId (PK)        │
                            │ encounterId              │◄── Encounter FK
                            │ patientId                │◄── Patient FK
                            │ requestedBy              │◄── User FK (Doctor)
                            │ testId (FK)              │
                            │ urgency                  │
                            │ clinicalNotes [PHI]      │
                            │ status                   │
                            │ specimenType             │
                            │ specimenReceivedAt       │
                            │ collectorId              │◄── User FK
                            │ labTechnicianId          │◄── User FK
                            │ resultValue [PHI]        │
                            │ resultFileUrl [PHI]      │
                            │ validatedBy              │◄── User FK (reviewer)
                            │ validatedAt              │
                            │ createdAt                │
                            │ updatedAt                │
                            └──────────────────────────┘
```

---

## Entity: TestCatalogue

> Owned by: Laboratory Service (`lab_db.test_catalogue`)

| Field | Type | Len | Mand | Default | Validation | Unique | Sensitive |
|-------|------|-----|------|---------|-----------|--------|-----------|
| `testId` | UUID | 36 | Yes | Generated | UUID v4 | Yes | No |
| `testCode` | VARCHAR | 20 | Yes | — | Alphanumeric; uppercase recommended | Yes | No |
| `testName` | VARCHAR | 200 | Yes | — | Non-empty | No | No |
| `specimenType` | VARCHAR | 100 | Yes | — | e.g., Blood, Urine, Stool, Swab | No | No |
| `turnaroundTimeMinutes` | INTEGER | — | No | NULL | > 0 | No | No |
| `referenceRangeLow` | DECIMAL(10,4) | — | No | NULL | Numeric | No | No |
| `referenceRangeHigh` | DECIMAL(10,4) | — | No | NULL | > referenceRangeLow if both present | No | No |
| `referenceRangeUnit` | VARCHAR | 50 | No | NULL | — | No | No |
| `referenceRangeBySex` | BOOLEAN | — | No | false | — | No | No |
| `referenceRangeByAge` | BOOLEAN | — | No | false | — | No | No |
| `isActive` | BOOLEAN | — | Yes | true | — | No | No |
| `createdAt` | TIMESTAMP | — | Yes | NOW() | ISO 8601 | No | No |
| `updatedAt` | TIMESTAMP | — | Yes | NOW() | ISO 8601 | No | No |

---

## Entity: LabRequest

> Owned by: Laboratory Service (`lab_db.lab_request`)  
> Source: SRS §8.6

| Field | Type | Len | Mand | Default | Validation | Unique | Sensitive |
|-------|------|-----|------|---------|-----------|--------|-----------|
| `labRequestId` | UUID | 36 | Yes | Generated | UUID v4 | Yes | No |
| `encounterId` | UUID | 36 | Yes | — | FK → Encounter | No | No |
| `patientId` | UUID | 36 | Yes | — | FK → Patient | No | No |
| `requestedBy` | UUID | 36 | Yes | — | FK → User (Doctor) | No | No |
| `testId` | UUID | 36 | Yes | — | FK → TestCatalogue | No | No |
| `urgency` | ENUM | — | Yes | ROUTINE | ROUTINE, URGENT, STAT | No | No |
| `clinicalNotes` | VARCHAR | 1000 | No | NULL | Free text | No | **Yes** |
| `status` | ENUM | — | Yes | REQUESTED | See state machine | No | No |
| `specimenType` | VARCHAR | 100 | No | NULL | Set at receipt | No | No |
| `specimenReceivedAt` | TIMESTAMP | — | No | NULL | Set on receipt; not user-editable | No | No |
| `collectorId` | UUID | 36 | No | NULL | FK → User | No | No |
| `labTechnicianId` | UUID | 36 | No | NULL | FK → User | No | No |
| `resultValue` | TEXT | 2000 | No | NULL | Numerical, text, or JSON for multi-component | No | **Yes** |
| `resultFileUrl` | VARCHAR | 500 | No | NULL | Internal URL to result PDF/image | No | **Yes** |
| `validatedBy` | UUID | 36 | No | NULL | FK → User (Lab reviewer) | No | No |
| `validatedAt` | TIMESTAMP | — | No | NULL | ISO 8601 | No | No |
| `createdAt` | TIMESTAMP | — | Yes | NOW() | ISO 8601 | No | No |
| `updatedAt` | TIMESTAMP | — | Yes | NOW() | ISO 8601 | No | No |

---

## Key Constraints

| Constraint | Rule |
|-----------|------|
| Unique `testCode` | Each test code is globally unique across active and inactive entries |
| Soft delete only | `test_catalogue.isActive = false` replaces DELETE; FK from `lab_request.testId` must always resolve |
| Validation gate | `resultValue` and `resultFileUrl` are only exposed to DOCTOR role after `status = AVAILABLE` |
| `specimenReceivedAt` immutability | Set by system on receipt; no UPDATE permitted after first write |
| `validatedAt` immutability | Set by system on validation; no UPDATE permitted after first write |
| Status progression | Only forward transitions per state machine; no backward transitions |
