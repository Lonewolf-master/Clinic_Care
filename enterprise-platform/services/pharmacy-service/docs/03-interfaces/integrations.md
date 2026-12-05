# Integrations — M5 Pharmacy and Inventory Management

---

## Integration Principles

- **No direct cross-service database access** (SRS-INT-23): The Pharmacy Service communicates only via its published API or the event bus. It never connects to `clinical_db`, `identity_db`, or any other service's database.
- **Versioned event schemas** (SRS-INT-25): All consumed and published events are versioned (e.g., `prescription.created.v1`).
- **Idempotent consumers** (SRS-INT-28): The event consumer handles duplicate event delivery without side effects.
- **Offline drug catalogue caching** (SRS-INT-31): Android tablets cache the drug catalogue for offline read access.

---

## Upstream Integrations (Pharmacy Service consumes)

### Clinical Service → Pharmacy Service

| Integration Point | Mechanism | Direction |
|-------------------|-----------|-----------|
| New prescription notification | `prescription.created.v1` event | Clinical → Pharmacy |

**Flow:**
1. Doctor creates prescription in Clinical Service
2. Clinical Service publishes `prescription.created.v1` to event bus
3. Pharmacy Service consumes event and stores prescription with status `PENDING`
4. Pharmacy staff see prescription in the PENDING queue via `GET /api/prescriptions?status=PENDING`

**Data received:** prescriptionId, encounterId, patientId, patientName (optional, OD-PHA-007), prescribedBy, prescribedAt, items (drugId, drugName, dosage, frequency, duration, route, notes)

**Owned field:** Pharmacy Service owns `prescription.status`; Clinical Service owns all other prescription fields.

---

### Identity Service → Pharmacy Service

| Integration Point | Mechanism | Direction |
|-------------------|-----------|-----------|
| JWT token validation | In-process JWT verify (shared public key) | Identity → Pharmacy |
| Role claims | JWT `roles` claim | Embedded in token |

**No runtime API call required:** Role-based access control is enforced by validating the JWT and reading its `roles` claim locally. The Pharmacy Service does not call the Identity Service at request time.

---

## Downstream Integrations (Pharmacy Service produces)

### Pharmacy Service → Notification Service

| Integration Point | Mechanism | Events |
|-------------------|-----------|--------|
| Low-stock alert | `pharmacy.stock.low` event | Triggers in-app alert to PHARMACY + ADMIN |
| Dispense complete | `pharmacy.drug.dispensed` event | Optionally triggers dispense confirmation |

**Low-stock alert delivery:**
- Target roles: `PHARMACY`, `ADMIN`
- Alert type: in-app notification (SRS-NFR-NOT-01)
- Threshold: configurable per drug via `drug.minimum_stock_level`

---

### Pharmacy Service → Audit Service

| Integration Point | Mechanism | Events |
|-------------------|-----------|--------|
| Dispense action | `pharmacy.drug.dispensed` event | Logged to audit trail |
| Stock receipt | `pharmacy.stock.received` event | Logged to audit trail |

---

## Mobile App Integration

### Android Tablet — Drug Catalogue Cache (SRS-INT-31)

| Aspect | Detail |
|--------|--------|
| Cache target | Drug formulary (name, dosage forms, unit, category, isActive) |
| Cache access | Read-only on tablet |
| Sync direction | Server → tablet on reconnection |
| Cache format | SQLite (SQLCipher encrypted, SRS-SEC-07) |
| Offline use | Pharmacy staff can view drug catalogue offline |
| Dispensing | NOT supported offline; requires real-time stock check |

**What is NOT cached:** Current stock levels, prescription queue, dispense records (all require real-time server data).

---

## Integration Boundaries

```
┌─────────────────────────────────────────────────────────┐
│                    Pharmacy Service                      │
│                                                          │
│  POST /api/prescriptions/{id}/dispense                   │
│  GET  /api/prescriptions?status=PENDING                  │
│  GET  /api/inventory                                     │
│  POST /api/inventory/receive                             │
│  POST /api/drugs                                         │
│  PATCH /api/drugs/{id}                                   │
│                                                          │
│  Consumes: prescription.created.v1                       │
│  Publishes: pharmacy.drug.dispensed                      │
│             pharmacy.stock.low                           │
│             pharmacy.stock.received                      │
└──────────────────────┬───────────────────────────────────┘
                       │ No direct DB cross-access
       ┌───────────────┼───────────────────┐
       ▼               ▼                   ▼
 Clinical Svc    Identity Svc       Notification Svc
 (event source)  (JWT issuer)       (alert consumer)
```

---

## SRS Integration References

| Reference | Rule |
|-----------|------|
| SRS-INT-23 | No direct cross-service database access |
| SRS-INT-25 | Versioned event schema |
| SRS-INT-28 | Idempotent event consumer |
| SRS-INT-31 | Drug catalogue cached on Android tablet (read-only) |
