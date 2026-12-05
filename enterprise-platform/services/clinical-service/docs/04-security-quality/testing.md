# Testing — Clinical/EMR Service (M3)

> Source: SRS TC-CLN-001..009; SRS-VER-01 (≥80% unit-test line coverage)

---

## Coverage Target

- **Unit test line coverage:** ≥ 80% (SRS-VER-01)
- **Framework:** Jest (Node.js)
- **Integration tests:** Use a test PostgreSQL database (`clinical_db_test`)

---

## Test Cases

### TC-CLN-001 — Create Encounter (FR-CLN-01)

| Scenario | Input | Expected |
|---|---|---|
| Happy path | Valid `patientId`, `encounterType: OPD` | 201; `status: OPEN`; `encounterId` generated |
| Invalid patient | `patientId` not found in Patient Service | 422 `PATIENT_NOT_ACTIVE` |
| Inactive patient | Patient exists but is inactive | 422 `PATIENT_NOT_ACTIVE` |
| Invalid encounterType | `encounterType: "INVALID"` | 400 `VALIDATION_ERROR` |
| Missing patientId | No `patientId` in body | 400 `VALIDATION_ERROR` |
| With appointmentId | Valid `appointmentId` | 201; `appointmentId` stored |
| Non-Doctor role | Nurse JWT | 403 `FORBIDDEN` |

---

### TC-CLN-002 — SOAP Note Entry (FR-CLN-02)

| Scenario | Input | Expected |
|---|---|---|
| Happy path | Valid SOAP sections on OPEN encounter | 200; content saved |
| Partial update | Only `soapSubjective` sent | 200; other sections unchanged |
| Field too long | Any SOAP field > 4 000 chars | 400 `VALIDATION_ERROR` |
| Finalized encounter | Attempt to update SOAP on FINALIZED | 409 `ENCOUNTER_FINALIZED` |
| Non-Doctor role | Nurse JWT | 403 `FORBIDDEN` |
| Encounter not found | Unknown `encounterId` | 404 `ENCOUNTER_NOT_FOUND` |

---

### TC-CLN-003 — ICD-10 Diagnosis Recording (FR-CLN-03)

| Scenario | Input | Expected |
|---|---|---|
| Happy path | Valid ICD-10 code, `isPrimary: true` | 201; diagnosis stored |
| Prefix search by code | `q=J18` | Returns codes starting with J18 |
| Prefix search by description | `q=pneumonia` | Returns matching descriptions |
| Second primary diagnosis | Submit second `isPrimary: true` | Conflict handled (see open-decisions OD-CLN-001) |
| Invalid ICD-10 code | Code not in bundled catalogue | 400 `VALIDATION_ERROR` |
| Offline search | No server connection | Returns results from local catalogue |

---

### TC-CLN-004 — Vital Signs Recording (FR-CLN-04)

| Scenario | Input | Expected |
|---|---|---|
| Happy path (all fields) | All vitals provided | 201; BMI computed |
| Partial vitals | Only temperature + BP | 201; null for other fields |
| BMI computation | `weightKg: 70`, `heightCm: 175` | `bmi: 22.86` |
| Multiple entries | Second vital-signs submission | 201; both records stored |
| Zero height | `heightCm: 0` | `bmi: null` (no division by zero) |
| Nurse role | Nurse JWT | 201 (Nurses may record vitals) |

---

### TC-CLN-005 — Prescription Creation (FR-CLN-05)

| Scenario | Input | Expected |
|---|---|---|
| Happy path | Valid items array | 201; `status: PENDING`; event published |
| Event published | Successful save | `prescription.created.v1` on event bus |
| Empty items array | `items: []` | 400 `VALIDATION_ERROR` |
| Missing drugName | Item without `drugName` | 400 `VALIDATION_ERROR` |
| Pharmacy sees prescription | Event consumed | Prescription visible in Pharmacy worklist |
| Non-Doctor role | Nurse JWT | 403 `FORBIDDEN` |

---

### TC-CLN-006 — Lab Test Request (FR-CLN-06)

| Scenario | Input | Expected |
|---|---|---|
| Happy path | Valid `testName` + `clinicalNotes` | 201; event published |
| Event published | Successful save | `lab.request.created.v1` on event bus |
| Missing testName | No `testName` | 400 `VALIDATION_ERROR` |
| Lab sees request | Event consumed | Request visible in Lab worklist |
| Non-Doctor role | Nurse JWT | 403 `FORBIDDEN` |

---

### TC-CLN-007 — Referral Recording (FR-CLN-07)

| Scenario | Input | Expected |
|---|---|---|
| Happy path | Valid `referredTo`, `reason`, `urgency` | 201; referral stored |
| Missing referredTo | No `referredTo` | 400 `VALIDATION_ERROR` |
| Missing reason | No `reason` | 400 `VALIDATION_ERROR` |
| Invalid urgency | `urgency: "NORMAL"` | 400 `VALIDATION_ERROR` |
| Referral visible in encounter | GET encounter | Referral appears in response |

---

### TC-CLN-008 — Lab Result Visibility (FR-CLN-08)

| Scenario | Input | Expected |
|---|---|---|
| Result AVAILABLE | `lab.result.validated.v1` processed | Result visible in encounter view |
| Result PENDING | Status = PENDING | Result NOT visible in encounter view |
| Doctor notification | `lab.result.validated.v1` consumed | In-app notification sent to treating Doctor |
| Wrong encounter | Result for different encounter | Does not appear in this encounter's view |

---

### TC-CLN-009 — Encounter Finalisation (FR-CLN-09)

| Scenario | Input | Expected |
|---|---|---|
| Happy path | OPEN encounter with ICD-10 in Assessment | 200; `status: FINALIZED`; `finalizedAt`, `finalizedBy` set |
| Missing ICD-10 | No ICD-10 code in Assessment | 422 `ASSESSMENT_MISSING_DIAGNOSIS` |
| Edit SOAP after finalise | PUT /soap on FINALIZED | 409 `ENCOUNTER_FINALIZED` |
| Non-Doctor finalise | Nurse JWT | 403 `FORBIDDEN` |
| Admin unlock (happy path) | Admin JWT + non-empty reason | 200; `status: OPEN`; audit entry with reason |
| Admin unlock (empty reason) | Admin JWT + empty string | 400 |
| Non-Admin unlock attempt | Doctor JWT | 403 `FORBIDDEN` |

---

## Cross-Module Acceptance Criteria

| Ref | Criterion |
|---|---|
| FR-CLN-08 + FR-NOT-02 | Lab result event triggers Doctor in-app notification via Notification Service |
| SRS-BRL-02 | Encounter creation blocked when Patient Service returns inactive status |
| SRS-BRL-03 | DB trigger `trg_encounter_finalized_lock` raises exception on direct DB SOAP edit |

---

## Performance Tests

| Target | Method |
|---|---|
| ≤ 2 s response under 20 concurrent users (NFR-PERF-01) | Load test with k6 or Artillery: 20 virtual users, mixed GET/POST on `/api/v1/encounters` |

---

## Recommended Test Directory Structure

```
src/
├── __tests__/
│   ├── unit/
│   │   ├── encounter.service.test.js
│   │   ├── soap.validation.test.js
│   │   ├── finalise.service.test.js
│   │   ├── prescription.service.test.js
│   │   ├── lab-request.service.test.js
│   │   ├── vital-signs.service.test.js
│   │   ├── diagnosis.service.test.js
│   │   └── icd10.search.test.js
│   ├── integration/
│   │   ├── encounter.api.test.js
│   │   ├── prescription.api.test.js
│   │   ├── lab-request.api.test.js
│   │   └── finalise.api.test.js
│   └── e2e/
│       ├── encounter-lifecycle.test.js
│       └── offline-sync.test.js
```
