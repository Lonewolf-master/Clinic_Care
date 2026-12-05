# Workflows — Clinical/EMR Service (M3)

> Source: SRS §4.3 FR-CLN-01..09, SRS-BRL-02, SRS-BRL-03

---

## WF-CLN-01 — Standard OPD Encounter Lifecycle

```
1. RECEPTION                        2. DOCTOR OPENS ENCOUNTER
   Patient checked in           →       Doctor selects patient
   (Appointment/Registration Svc)       POST /api/encounters
                                         {patientId, encounterType: OPD}
                                         ← 201 {encounterId, status: OPEN}

3. VITAL SIGNS (Doctor/Nurse)
   POST /api/encounters/{id}/vitals
    {temperature, bp, pulse, respRate, o2sat, weight, height}
    ← 201 {vitalSignsId, bmi: computed}

4. SOAP NOTE ENTRY (Doctor)
   PUT /api/encounters/{id}/soap
    {soapSubjective, soapObjective, soapAssessment, soapPlan}
    ← 200 (saved, encounter still OPEN)
   [SRS-INT-05: warning before each submit]

5. DIAGNOSIS RECORDING (Doctor)
   GET /api/icd10/search?q=J18   ← prefix search, bundled catalogue
    ← [{code, description}, ...]
   POST /api/encounters/{id}/diagnoses
    {code: "J18.9", description: "Pneumonia, unspecified", isPrimary: true}
    ← 201

6a. PRESCRIPTION (optional, Doctor)
   POST /api/encounters/{id}/prescriptions
    {items: [{drugName, dosage, frequency, duration, route}]}
    ← 201
    → EVENT: prescription.created.v1 → Pharmacy Service

6b. LAB REQUEST (optional, Doctor)
   POST /api/encounters/{id}/lab-requests
    {testName, clinicalNotes}
    ← 201
    → EVENT: lab.request.created.v1 → Laboratory Service

6c. REFERRAL (optional, Doctor)
   POST /api/encounters/{id}/referrals
    {referredTo, reason, urgency, notes}
    ← 201

7. LAB RESULT RETURNS (async)
   Laboratory Service posts result → EVENT: lab.result.validated.v1
   Notification Service → Doctor in-app alert (FR-NOT-02)
   Doctor views result in encounter view (status = AVAILABLE)

8. FINALISATION (Doctor)
   POST /api/encounters/{id}/finalise
    Pre-condition: soapAssessment has ≥1 ICD-10 code
    ← 200 {status: FINALIZED, finalizedAt, finalizedBy}
    SOAP + diagnoses become READ-ONLY (SRS-BRL-03)
```

---

## WF-CLN-02 — Admin Unlock Workflow

```
1. Doctor or clinical staff identifies error in FINALIZED encounter
2. Doctor requests Admin to unlock
3. Admin POSTs unlock with mandatory reason:
   POST /api/encounters/{id}/unlock
    {reason: "Incorrect ICD-10 code entered at finalisation"}
    ← 200 {status: OPEN}
    AUDIT LOG: encounter.unlocked event with reason, adminId, timestamp

4. Doctor corrects the error (SOAP note, diagnosis, etc.)
5. Doctor re-finalises:
   POST /api/encounters/{id}/finalise
    ← 200 {status: FINALIZED}
```

---

## WF-CLN-03 — Offline SOAP Documentation

```
[Device goes offline]

1. Doctor opens encounter from local cache (SQLite/SQLCipher)
2. Doctor edits SOAP sections → stored to outbound sync queue
3. Doctor creates prescription → stored to outbound sync queue
   (event will be published when sync completes)
4. Device reconnects

[Sync]
5. App POSTs sync queue to server sync endpoint
6. Server processes operations in timestamp order
7. If non-clinical fields: auto-merged
   If clinical fields (SOAP, diagnoses): conflict presented to Doctor
8. Doctor resolves any conflicts
9. Events published for prescriptions/lab requests (prescription.created.v1, lab.request.created.v1)
```

---

## WF-CLN-04 — ICD-10 Search and Selection

```
1. Doctor begins typing code or description in Assessment field
2. App queries bundled ICD-10 catalogue (offline-capable):
   GET /api/icd10/search?q=J18&limit=10
3. Dropdown displays up to 10 matching results:
   [{code: "J18.0", description: "Bronchopneumonia"}, ...]
4. Doctor selects one or more codes
5. First selected = isPrimary; subsequent = isSecondary
6. Assessment field stores structured code references
```
