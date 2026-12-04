# Integrations — Clinical/EMR Service (M3)

> Source: SRS §4.3, §7 (SRS-INT-21..29), SRS-INT-23

---

## Service Integration Map

```
┌────────────────────────────────────────────────────────────────────────┐
│                        ClinicCare System                               │
│                                                                        │
│  ┌────────────────┐  REST (validate)   ┌─────────────────────────┐   │
│  │ Patient Service│◀──────────────────── Clinical/EMR Service (M3) │   │
│  └────────────────┘                    │                          │   │
│                                        │                          │   │
│  ┌─────────────────┐  REST (optional)  │                          │   │
│  │Appointment Svc  │◀──────────────────│                          │   │
│  └─────────────────┘                   │                          │   │
│                                        │                          │   │
│  ┌────────────────┐  prescription.     │                          │   │
│  │Pharmacy Svc(M5)│◀──created.v1 ──────│    (event bus)          │   │
│  └────────────────┘                    │                          │   │
│                                        │                          │   │
│  ┌────────────────┐  lab.request.      │                          │   │
│  │Laboratory  (M4)│◀──created.v1 ──────│                          │   │
│  │                │                    │                          │   │
│  │                │  lab.result.       │                          │   │
│  │                │──validated.v1 ─────┼──► Notification Svc      │   │
│  └────────────────┘                    │       │ in-app alert     │   │
│                                        │       ▼                  │   │
│                                        │   Doctor (Android)       │   │
│                                        └──────────────────────────┘   │
└────────────────────────────────────────────────────────────────────────┘
```

---

## Integration Descriptions

### 1. Patient Service (read — synchronous)

| Property | Detail |
|---|---|
| Direction | Clinical/EMR → Patient Service |
| Pattern | Synchronous REST (SRS-INT-21) |
| Trigger | On `POST /api/v1/encounters` |
| Purpose | Validate that `patientId` refers to an active patient (SRS-BRL-02) |
| Data flow | Clinical/EMR queries Patient Service; Patient Service returns patient status |
| Failure | If Patient Service is unreachable: fail-fast with HTTP 503; do not create encounter |

---

### 2. Appointment Service (read — synchronous, optional)

| Property | Detail |
|---|---|
| Direction | Clinical/EMR → Appointment Service |
| Pattern | Synchronous REST (SRS-INT-21) |
| Trigger | On `POST /api/v1/encounters` when `appointmentId` is provided |
| Purpose | Validate that the appointment exists and belongs to the patient |
| Data flow | Clinical/EMR queries Appointment Service for appointment details |
| Failure | If `appointmentId` is not found: reject with HTTP 422 |

---

### 3. Pharmacy Service (async — event published)

| Property | Detail |
|---|---|
| Direction | Clinical/EMR → Pharmacy Service |
| Pattern | Async event (SRS-INT-22) |
| Event | `prescription.created.v1` |
| Trigger | On successful prescription save |
| Purpose | Make prescription immediately visible to Pharmacy without polling |
| Data ownership | Clinical/EMR creates and owns the prescription record. Pharmacy Service owns status transitions. |

---

### 4. Laboratory Service (async — event published + result displayed)

| Property | Detail |
|---|---|
| Direction | Clinical/EMR → Laboratory (event published) |
| Pattern | Async event (SRS-INT-22) |
| Event published | `lab.request.created.v1` |
| Trigger | On successful lab request save |
| Purpose | Make lab request immediately visible to Lab |
| Result display | Lab publishes `lab.result.validated.v1`; Clinical/EMR shows result in encounter when `AVAILABLE` |
| Data ownership | Laboratory Service owns lab result data; Clinical/EMR displays it read-only |

---

### 5. Notification Service (async — event consumed by Notification Svc)

| Property | Detail |
|---|---|
| Direction | Laboratory Service → Notification Service (event chain) |
| Pattern | Async event consumed by Notification Service |
| Trigger | `lab.result.validated.v1` from Laboratory Service |
| Effect | Doctor receives in-app notification referencing the encounter (FR-NOT-02) |
| M3 role | Passive — M3 does not publish to Notification directly |

---

## Cross-Service Data Ownership

| Data | Owned By | M3 Access |
|---|---|---|
| Patient demographics | Patient Service | Read-only (REST query) |
| Appointment details | Appointment Service | Read-only (REST query) |
| Encounter + SOAP + diagnoses + vitals | Clinical/EMR (M3) | Read/Write |
| Prescription items | Clinical/EMR (M3) | Write (create) |
| Prescription status | Pharmacy Service (M5) | Read-only |
| Lab request | Clinical/EMR (M3) | Write (create) |
| Lab result | Laboratory Service (M4) | Read-only |

---

## Out-of-Scope Integrations

| Integration | Reason |
|---|---|
| HL7 FHIR export | Not in SRS v1.0 scope |
| External HIS/EMR systems | Not in SRS v1.0 scope |
| External lab instruments (ASTM/LIS) | M4 Laboratory Service concern |
