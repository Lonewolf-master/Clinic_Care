# Workflows — M5 Pharmacy and Inventory Management

---

## WF-PHA-01 — Prescription Dispensing Workflow

**Actors:** Pharmacy Staff, Pharmacy Service, Clinical Service (event publisher), Billing Service (downstream consumer)

```
Clinical Service                Event Bus              Pharmacy Service            Pharmacy Staff
      │                             │                        │                          │
      │── prescription.created.v1 ─▶│                        │                          │
      │                             │── deliver event ───────▶│                          │
      │                             │                        │ Dedup by prescriptionId   │
      │                             │                        │ Store in pharmacy_db      │
      │                             │                        │                          │
      │                             │                        │◀── GET /prescriptions ───│
      │                             │                        │      ?status=PENDING      │
      │                             │                        │── [list] ───────────────▶│
      │                             │                        │                          │
      │                             │                        │◀── POST /{id}/dispense ──│
      │                             │                        │   {items: [...]}          │
      │                             │                        │                          │
      │                             │                        │ Validate JWT + PHARMACY   │
      │                             │                        │ Check stock per item      │
      │                             │                        │   ↳ stock = 0? → 422     │
      │                             │                        │   ↳ stock > 0? → proceed │
      │                             │                        │ DB transaction:           │
      │                             │                        │   Insert dispense_record  │
      │                             │                        │   Decrement stock         │
      │                             │                        │   Insert stock_movement   │
      │                             │                        │   Update status           │
      │                             │                        │   Check low-stock alert   │
      │                             │                        │── [200 OK] ─────────────▶│
      │                             │                        │                          │
Billing Service reads dispense record for invoice generation
```

### Decision Points

| Decision | Condition | Outcome |
|---------|----------|---------|
| Stock check | stock = 0 | Reject item; HTTP 422 ERR_BUSINESS_RULE |
| Stock check | 0 < stock < requested | Accept partial; status = PARTIALLY_DISPENSED |
| Stock check | stock ≥ requested | Accept full; status = DISPENSED |
| Multi-item Rx | Some items zero-stock | Reject zero-stock items; dispense available items |

---

## WF-PHA-02 — Stock Receipt Workflow

**Actor:** Pharmacy Staff or Admin

```
Pharmacy Staff/Admin                  Pharmacy Service               PostgreSQL
        │                                    │                           │
        │── POST /api/inventory/receive ─────▶│                           │
        │   {drugId, qty, reason, batchNum}   │                           │
        │                                    │ Validate JWT + role        │
        │                                    │ Validate qty > 0           │
        │                                    │                           │
        │                                    │── BEGIN TRANSACTION ──────▶│
        │                                    │── INSERT stock_movement ──▶│
        │                                    │      type=RECEIVED         │
        │                                    │      qty=+N                │
        │                                    │── UPDATE drug_inventory ──▶│
        │                                    │      current_stock += N    │
        │                                    │── COMMIT ─────────────────▶│
        │                                    │                           │
        │◀── 201 Created ────────────────────│                           │
        │    {movementId, newStockLevel}      │                           │
```

---

## WF-PHA-03 — Low-Stock Alert Workflow

**Trigger:** Any stock decrement (dispense, adjustment-out)

```
Pharmacy Service (post-dispense)
        │
        │ After each stock decrement:
        │   SELECT current_stock, minimum_stock_level
        │   FROM drug_inventory WHERE drug_id = :id
        │
        ├─ current_stock > minimum_stock_level → no alert
        │
        └─ current_stock ≤ minimum_stock_level → emit alert
                │
                ├── Insert audit event: LOW_STOCK_ALERT (audit_log)
                ├── Push in-app alert to PHARMACY role users
                └── Push in-app alert to ADMIN role users
```

**Note:** Procurement / purchase order is out of scope (SRS §4.5). Alert is informational only.

---

## WF-PHA-04 — Drug Catalogue Management Workflow

**Actor:** Admin

```
Admin                    API Gateway              Pharmacy Service           PostgreSQL
  │                          │                         │                        │
  │── POST /api/drugs ───────▶│                         │                        │
  │   {formulary fields}      │── validate JWT + ADMIN ─▶│                        │
  │                           │                         │ Validate fields        │
  │                           │                         │── INSERT drug ─────────▶│
  │                           │                         │── INSERT drug_inventory ▶│
  │                           │                         │   (initial stock = 0)   │
  │◀── 201 Created ───────────│◀─────────────────────── │                        │
  │    {drugId}               │                         │                        │

Deactivation:
  │── PUT /api/drugs/{id} ────▶ ... ─▶│ SET isActive=false       │
  │   {isActive: false}        │      │ Inactive drug blocked     │
  │                            │      │ from dispense             │
```

---

## WF-PHA-05 — Offline Prescription View (Tablet)

**Scenario:** Android tablet loses LAN connectivity

```
Android Tablet (offline)
        │
        │ Prescription cache (last sync): read-only
        │   - Shows prescriptions as of last successful sync
        │   - New prescriptions (created after disconnect) NOT visible
        │
        │ Drug catalogue cache: read-only (SRS-INT-31)
        │   - Full formulary available for reference
        │
        │ Dispense actions: BLOCKED (requires server for stock update)
        │   - Attempting dispense while offline shows connectivity error
        │
        │ On reconnect:
        │   - Sync pull fetches new prescriptions from server
        │   - Prescription list refreshed
```

**Key constraint:** Dispensing requires real-time stock check → cannot be done offline. The offline mode for Pharmacy is read-only prescription and catalogue viewing only.
