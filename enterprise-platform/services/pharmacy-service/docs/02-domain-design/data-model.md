# Data Model — M5 Pharmacy and Inventory Management

---

## Entity Relationship Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        External Entities (read-only references)          │
│  Patient (Patient Svc)   User (Identity Svc)   Encounter (Clinical Svc) │
└──────────┬────────────────────┬──────────────────────┬──────────────────┘
           │ patientId          │ userId               │ encounterId
           │                    │                      │
           ▼                    │                      │
┌──────────────────────┐        │                      │
│     Prescription     │◀───────┘                      │
│      (Pharmacy Svc)  │        prescribedBy          │
│                      │◀──────────────────────────────┘
│ prescriptionId (PK)  │        encounterId
│ encounterId          │
│ patientId            │
│ prescribedBy (userId)│
│ prescribedAt         │        ┌──────────────────────┐
│ items (JSON Array)   │──1:N──▶│   DispenseRecord     │
│ status               │        │                      │
└──────────────────────┘        │ dispenseId (PK)      │
                                │ prescriptionId (FK)  │
                                │ drugId (FK) ──────────────▶┌─────────────┐
                                │ quantityDispensed    │     │    Drug     │
                                │ dispensedBy (userId) │     │ (Formulary) │
                                │ dispensedAt          │     │             │
                                │ batchNumber          │     │ drugId (PK) │
                                └──────────────────────┘     │ drugName    │
                                                              │ brandName   │
┌──────────────────────┐                                      │ unit        │
│    DrugInventory     │◀─────────── drugId (FK) ────────────│ category    │
│                      │                                      │ dosageForms │
│ inventoryId (PK)     │        ┌──────────────────────┐     │ isControlled│
│ drugId (FK, unique)  │──1:N──▶│   StockMovement      │     │ minStockLvl │
│ currentStock         │        │                      │     │ isActive    │
└──────────────────────┘        │ movementId (PK)      │     └─────────────┘
                                │ drugId (FK)          │
                                │ movementType         │
                                │ quantity             │
                                │ reason               │
                                │ userId (FK)          │
                                │ movedAt              │
                                │ referenceId          │
                                └──────────────────────┘
```

---

## Entity Definitions

### Drug (Formulary)

| Field | Type | Mandatory | Constraints | Notes |
|-------|------|-----------|------------|-------|
| drugId | UUID | Yes | PK, v4 | System-generated |
| drugName | VARCHAR(200) | Yes | Non-empty; unique within active drugs | Generic name |
| brandName | VARCHAR(200) | No | NULL if not provided | Trade name |
| unit | VARCHAR(50) | Yes | Non-empty | e.g., tablet, ml, vial |
| category | VARCHAR(100) | Yes | Non-empty | Therapeutic category |
| dosageForms | VARCHAR(200) | Yes | Comma-separated or JSON array | e.g., tablet, capsule |
| isControlledSubstance | BOOLEAN | Yes | Default false | Flag for future controlled-substance handling |
| minimumStockLevel | INTEGER | Yes | ≥ 0; default 0 | Low-stock alert threshold; 0 = no alert |
| isActive | BOOLEAN | Yes | Default true | Soft delete; inactive drugs not dispensable |
| createdBy | UUID | Yes | FK → User | Admin who created the drug record |
| createdAt | TIMESTAMP | Yes | UTC, now | System-generated |
| updatedAt | TIMESTAMP | Yes | UTC, now | System-generated; updated on each change |

**Owner:** Pharmacy Service  
**Offline cache:** YES — cached on Android tablet (SRS-INT-31); read-only on tablet

---

### DrugInventory

| Field | Type | Mandatory | Constraints | Notes |
|-------|------|-----------|------------|-------|
| inventoryId | UUID | Yes | PK, v4 | System-generated |
| drugId | UUID | Yes | FK → Drug; UNIQUE | One inventory record per drug |
| currentStock | INTEGER | Yes | ≥ 0 | Maintained atomically; never negative |
| updatedAt | TIMESTAMP | Yes | UTC | Updated on each stock movement |

**currentStock** is a materialized cache of `SUM(stock_movement.quantity)` for the drug. It is updated atomically in the same transaction as each stock movement (append-only double-entry pattern).

---

### StockMovement

| Field | Type | Mandatory | Constraints | Notes |
|-------|------|-----------|------------|-------|
| movementId | UUID | Yes | PK, v4 | System-generated |
| drugId | UUID | Yes | FK → Drug | The drug affected |
| movementType | ENUM | Yes | DISPENSED, RECEIVED, ADJUSTED, EXPIRED, DAMAGED | Classification |
| quantity | INTEGER | Yes | ≠ 0; negative for outflows, positive for inflows | Signed quantity |
| reason | VARCHAR(500) | Yes | Non-empty | Required for all movements |
| userId | UUID | Yes | FK → User | Who performed the action |
| movedAt | TIMESTAMP | Yes | UTC, now | System-generated |
| referenceId | UUID | No | NULL or FK to dispense_record for DISPENSED | Links movement to source |

**Immutable:** No UPDATE or DELETE permitted (SRS-BRL-13)

---

### Prescription (Pharmacy copy)

The Pharmacy Service maintains a local copy of prescription metadata received via `prescription.created.v1` event. It does NOT replicate clinical content beyond what is needed for dispensing.

| Field | Type | Mandatory | Constraints | Notes |
|-------|------|-----------|------------|-------|
| prescriptionId | UUID | Yes | PK; received from Clinical Svc | UUID v4; not generated by Pharmacy |
| encounterId | UUID | Yes | From event | Reference only |
| patientId | UUID | Yes | From event | Reference only; PHI field |
| patientName | VARCHAR(200) | No | From event (optional, OD-PHA-007) | Display only; PHI; null when the event had no name |
| prescribedBy | UUID | Yes | FK → User | Prescribing doctor |
| prescribedAt | TIMESTAMP | Yes | From event | UTC ISO 8601 |
| items | JSONB | Yes | Array of {drugId, drugName, dosage, frequency, duration, route, notes} | From event; PHI |
| status | ENUM | Yes | PENDING, DISPENSED, PARTIALLY_DISPENSED, CANCELLED | Managed by Pharmacy Svc |
| receivedAt | TIMESTAMP | Yes | UTC, now | When event was consumed |

**PHI classification:** `patientId`, `patientName`, `items` are sensitive (SRS-SEC-06)

---

### DispenseRecord

| Field | Type | Mandatory | Constraints | Notes |
|-------|------|-----------|------------|-------|
| dispenseId | UUID | Yes | PK, v4 | System-generated |
| prescriptionId | UUID | Yes | FK → Prescription | Links to prescription |
| drugId | UUID | Yes | FK → Drug | The dispensed drug |
| quantityDispensed | INTEGER | Yes | > 0 | Actual quantity given |
| dispensedBy | UUID | Yes | FK → User | Pharmacy Staff |
| dispensedAt | TIMESTAMP | Yes | UTC, now | System-generated |
| batchNumber | VARCHAR(100) | No | NULL if not applicable | For drug traceability |

---

## Key Constraints

| Constraint | Rule |
|-----------|------|
| `drug_inventory.currentStock >= 0` | Enforced by atomic check-and-decrement |
| `stock_movement` is append-only | No UPDATE/DELETE; corrections via new ADJUSTED row |
| One `drug_inventory` row per `drugId` | UNIQUE constraint on `drugId` |
| `prescription.prescriptionId` unique | Deduplication enforced by Pharmacy Service consumer |
| `drug.isControlledSubstance` default false | Must be explicitly set for controlled drugs |
