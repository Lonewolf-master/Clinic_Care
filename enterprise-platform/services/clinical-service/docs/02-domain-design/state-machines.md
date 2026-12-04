# State Machines — Clinical/EMR Service (M3)

> Source: SRS §4.3 FR-CLN-01, FR-CLN-09, SRS-BRL-03

---

## SM-CLN-01 — Encounter Status

### States

| State | Description |
|---|---|
| `OPEN` | Encounter is active; SOAP notes, diagnoses, prescriptions, lab requests, referrals can be written |
| `FINALIZED` | Encounter is locked; SOAP and diagnoses are read-only; only Admin can unlock |

### Transitions

```
         ┌──────────────────────────────────────────────────────┐
         │                                                      │
         ▼                                                      │
   ┌──────────┐   POST /finalise           ┌─────────────┐    │
   │   OPEN   │  ─────────────────────────▶│  FINALIZED  │    │
   └──────────┘  (Doctor; requires ICD-10  └─────────────┘    │
         ▲        in soapAssessment)                │          │
         │                                          │          │
         └──────────────────────────────────────────┘          │
              POST /unlock                                      │
              (Admin; mandatory reason → audit log)             │
                                                               │
   ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┘
   Initial state: OPEN  (set on POST /api/encounters)
```

### Transition Rules

| From | To | Actor | Pre-conditions | Post-actions |
|---|---|---|---|---|
| `OPEN` | `FINALIZED` | Doctor | `soapAssessment` contains ≥1 ICD-10 code | Set `finalizedAt`, `finalizedBy`; emit audit `encounter.finalized` |
| `FINALIZED` | `OPEN` | Admin | Non-empty `unlockReason` provided | Store `unlockReason` in audit log; emit `encounter.unlocked` |

### Rejected Transitions

| Attempt | Error |
|---|---|
| Edit SOAP on `FINALIZED` | HTTP 409 `ENCOUNTER_FINALIZED` |
| Edit diagnoses on `FINALIZED` | HTTP 409 `ENCOUNTER_FINALIZED` |
| Finalise with no ICD-10 in Assessment | HTTP 422 `ASSESSMENT_MISSING_DIAGNOSIS` |
| Admin unlock with empty reason | HTTP 400 |

---

## SM-CLN-02 — Prescription Status

> **Note:** Prescription status is **owned by the Pharmacy Service** (M5). The Clinical/EMR Service creates prescriptions with `PENDING` and does not update status.

| State | Owner |
|---|---|
| `PENDING` | Set by Clinical/EMR Service on creation |
| `DISPENSED` | Set by Pharmacy Service |
| `PARTIALLY_DISPENSED` | Set by Pharmacy Service |
| `CANCELLED` | Set by Pharmacy Service |

### Transition Diagram (Pharmacy-owned)

```
  ┌─────────┐
  │ PENDING │
  └────┬────┘
       │
  ┌────┴──────────────────────────┐
  │                               │
  ▼                               ▼
┌────────────┐           ┌─────────────────────┐
│ DISPENSED  │           │ PARTIALLY_DISPENSED │
└────────────┘           └──────────┬──────────┘
                                    │
                                    ▼
                             ┌────────────┐
                             │ DISPENSED  │ (fully dispensed later)
                             └────────────┘

From PENDING or PARTIALLY_DISPENSED:
  → CANCELLED (Pharmacy decision)
```

---

## SM-CLN-03 — Lab Request Status

> **Note:** Lab request status is **owned by the Laboratory Service** (M4).

| State | Visible in encounter |
|---|---|
| `PENDING` | No result displayed |
| `IN_PROGRESS` | No result displayed |
| `AVAILABLE` | ✅ Result displayed; Doctor notification sent |
| `CANCELLED` | No result displayed |
