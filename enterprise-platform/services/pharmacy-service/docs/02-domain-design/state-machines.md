# State Machines — M5 Pharmacy and Inventory Management

---

## SM-PHA-01 — Prescription Status State Machine

**Entity:** `prescription` (owned by Pharmacy Service — status field only; clinical content owned by Clinical Service)

```
                         ┌──────────────────────────────┐
                         │  prescription.created event  │
                         │  received from Clinical Svc  │
                         └──────────────┬───────────────┘
                                        │
                                        ▼
                               ┌─────────────────┐
                               │     PENDING      │
                               │                  │
                               │ All items await  │
                               │ dispensing       │
                               └────────┬─────────┘
                                        │
                    ┌───────────────────┼──────────────────────┐
                    │                   │                      │
                    ▼                   ▼                      ▼
        ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
        │    DISPENSED     │  │   PARTIALLY_     │  │   CANCELLED      │
        │                  │  │   DISPENSED      │  │                  │
        │ All items fully  │  │                  │  │ Voided by Admin  │
        │ dispensed        │  │ ≥1 item partial  │  │ or doctor        │
        │                  │  │ due to low stock │  │                  │
        └──────────────────┘  └──────────────────┘  └──────────────────┘
              (terminal)             │                     (terminal)
                                     │
                              ┌──────▼──────────┐
                              │  (re-dispense   │
                              │   remaining     │
                              │   items later)  │
                              └─────────────────┘
```

### Valid Transitions

| From | To | Trigger | Condition |
|------|----|---------|-----------|
| PENDING | DISPENSED | POST /{id}/dispense | All items fully dispensed |
| PENDING | PARTIALLY_DISPENSED | POST /{id}/dispense | ≥ 1 item partially dispensed due to stock |
| PENDING | CANCELLED | Admin/Doctor cancels | Manual action |
| PARTIALLY_DISPENSED | DISPENSED | POST /{id}/dispense (remaining items) | All remaining items dispensed |
| PARTIALLY_DISPENSED | CANCELLED | Admin/Doctor cancels | Manual action |

### Invariants
- A prescription in DISPENSED or CANCELLED state CANNOT be re-opened for dispensing
- The `status` field on a prescription is ONLY written by Pharmacy Service (Clinical Service sets initial status = PENDING on creation)
- SRS-BRL-05: transition to DISPENSED or PARTIALLY_DISPENSED is BLOCKED if any item being dispensed has stock = 0

---

## SM-PHA-02 — Stock Movement Types (not a state machine; classification)

Stock movements are records with no state transitions. Each movement is immutable after creation (SRS-BRL-13).

| Movement Type | Stock Effect | Who Creates | Trigger |
|--------------|-------------|------------|---------|
| `RECEIVED` | + (increase) | Pharmacy Staff / Admin | Stock delivery receipt |
| `DISPENSED` | − (decrease) | System (auto on dispense) | POST /{id}/dispense |
| `ADJUSTED` | + or − | Pharmacy Staff / Admin | Inventory correction |
| `EXPIRED` | − | Pharmacy Staff / Admin | Drug expiry write-off |
| `DAMAGED` | − | Pharmacy Staff / Admin | Damaged goods write-off |

**Current stock level** = `SUM(quantity) OVER all movements for drug_id`

---

## SM-PHA-03 — Drug Status State Machine

**Entity:** `drug` in the drug catalogue (formulary)

```
                    ┌──────────────────────────┐
                    │  POST /api/drugs (Admin) │
                    └────────────┬─────────────┘
                                 │
                                 ▼
                       ┌──────────────────┐
                       │     ACTIVE       │
                       │                  │
                       │ Dispensable      │
                       │ Visible in UI    │
                       └────────┬─────────┘
                                │
                       PUT /api/drugs/{id}
                       {isActive: false}
                                │
                                ▼
                       ┌──────────────────┐
                       │    INACTIVE      │
                       │                  │
                       │ Not dispensable  │
                       │ Hidden in        │
                       │ dispense dropdowns│
                       │ Retained in DB   │
                       └────────┬─────────┘
                                │
                       PUT /api/drugs/{id}
                       {isActive: true} (reactivate)
                                │
                                ▼
                             ACTIVE
```

### Invariants
- An INACTIVE drug CANNOT be dispensed (enforced in service layer, not just UI)
- Historical dispense records referencing an INACTIVE drug remain valid and readable
- Drug records are NEVER hard-deleted (referential integrity with dispense_record and stock_movement)

---

## SM-PHA-04 — Low-Stock Alert Lifecycle

```
                 Stock decremented below minimumStockLevel
                                │
                                ▼
                   ┌────────────────────────┐
                   │  ALERT_TRIGGERED       │
                   │                        │
                   │ In-app notification    │
                   │ sent to PHARMACY +     │
                   │ ADMIN roles            │
                   │ Audit log entry        │
                   └────────────┬───────────┘
                                │
                    ┌───────────┴───────────┐
                    │                       │
                    ▼                       ▼
        ┌──────────────────┐    ┌──────────────────────┐
        │  ACKNOWLEDGED    │    │ STOCK_REPLENISHED     │
        │                  │    │                       │
        │ User dismissed   │    │ Stock receipt raises  │
        │ notification     │    │ stock above minimum   │
        └──────────────────┘    └──────────────────────┘
              (UI-side)                 (auto)
```

**Note:** The alert state is managed in the notification layer (M10), not in Pharmacy Service's database. Pharmacy Service emits the alert trigger; alert delivery and acknowledgment are handled by the Notification Service.
