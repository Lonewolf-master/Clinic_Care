# State Machines — Laboratory Management (M4)

## LabRequest Status Machine

### States

| Status | Description |
|--------|-------------|
| `REQUESTED` | Test request received from Clinical Service; awaiting specimen |
| `SPECIMEN_RECEIVED` | Specimen acknowledged by lab staff; collection metadata recorded |
| `IN_PROGRESS` | Result entry has begun |
| `RESULT_PENDING_VALIDATION` | Result saved; awaiting authorised validation |
| `VALIDATED` | Result validated by authorised reviewer |
| `AVAILABLE` | Result released to clinical team; doctor notified |
| `CANCELLED` | Request cancelled before validation |

### Transition Diagram

```
                   ┌─────────────────────────────────────────────┐
                   │ CANCELLED                                     │
                   └─────────────────────────────────────────────┘
                         ▲         ▲          ▲
                         │         │          │
[System via event]       │         │          │ (LABORATORY/ADMIN + reason)
        │                │         │          │
        ▼                │         │          │
    REQUESTED ───────────┘         │          │
        │                          │          │
        │ [LABORATORY: mark received]         │
        ▼                          │          │
 SPECIMEN_RECEIVED ────────────────┘          │
        │                                     │
        │ [LABORATORY: begin result entry]    │
        ▼                                     │
   IN_PROGRESS ───────────────────────────────┘
        │
        │ [LABORATORY: save result]
        ▼
 RESULT_PENDING_VALIDATION
        │
        │ [LABORATORY authorised reviewer: validate]
        │ (SRS-BRL-04 gate)
        ▼
   VALIDATED
        │
        │ [System: auto-transition after validation]
        ▼
   AVAILABLE ──────────────────────► (doctor notified; result in encounter)
```

### Transition Rules

| Transition | From | To | Actor | Conditions |
|-----------|------|----|-------|-----------|
| T1 | — | REQUESTED | System | Event `lab.request.created.v1` received |
| T2 | REQUESTED | SPECIMEN_RECEIVED | LABORATORY | Staff marks specimen received |
| T3 | SPECIMEN_RECEIVED | IN_PROGRESS | LABORATORY | Staff begins result entry |
| T4 | IN_PROGRESS | RESULT_PENDING_VALIDATION | LABORATORY | Staff saves completed result |
| T5 | RESULT_PENDING_VALIDATION | VALIDATED | LABORATORY (reviewer) | Explicit validation; SRS-BRL-04 gate |
| T6 | VALIDATED | AVAILABLE | System | Auto-transition immediately after T5 |
| T7 | REQUESTED | CANCELLED | LABORATORY or ADMIN | Cancellation with mandatory reason |
| T8 | SPECIMEN_RECEIVED | CANCELLED | LABORATORY or ADMIN | Cancellation with mandatory reason |
| T9 | IN_PROGRESS | CANCELLED | LABORATORY or ADMIN | Cancellation with mandatory reason |

### Forbidden Transitions

| Attempted Transition | Result |
|---------------------|--------|
| Any status → VALIDATED (skipping T5) | HTTP 422 Unprocessable Entity |
| VALIDATED → any prior status | HTTP 422 — validation is irreversible |
| AVAILABLE → any prior status | HTTP 422 — result cannot be recalled |
| CANCELLED → any status | HTTP 422 — cancellation is terminal |

---

## TestCatalogue Active State

TestCatalogue entries use a simple boolean flag, not a full state machine.

| State | `isActive` | Visible in ordering picker | Historical records preserved |
|-------|-----------|---------------------------|------------------------------|
| Active | `true` | Yes | — |
| Inactive | `false` | No | Yes — FK references remain valid |

**Rule:** Test entries SHALL NOT be hard-deleted. Set `isActive = false` to deactivate.
