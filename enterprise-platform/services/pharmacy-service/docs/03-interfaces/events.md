# Events — M5 Pharmacy and Inventory Management

---

## Event Architecture

The Pharmacy Service communicates with other microservices via an async event bus. Events follow a versioned schema format (SRS-INT-25).

---

## Consumed Events

### `prescription.created.v1`

**Source:** Clinical Service  
**Consumer:** Pharmacy Service  
**SRS Reference:** SRS-INT-28 (idempotent consumer)

**Purpose:** Notifies the Pharmacy Service that a new prescription has been written and is ready for dispensing.

**Schema:**

```json
{
  "eventId": "uuid",
  "eventType": "prescription.created.v1",
  "timestamp": "ISO 8601",
  "source": "clinical-service",
  "data": {
    "prescriptionId": "uuid",
    "encounterId": "uuid",
    "patientId": "uuid",
    "patientName": "string",
    "prescribedBy": "uuid",
    "prescribedAt": "ISO 8601",
    "items": [
      {
        "drugId": "uuid",
        "drugName": "string",
        "dosage": "string",
        "frequency": "string",
        "duration": "string",
        "route": "string",
        "notes": "string"
      }
    ]
  }
}
```

`patientName` is optional and may be absent or `null` (OD-PHA-007): clinical-svc stores only the patient id and cannot resolve names while OD-CLN-006 is open. The queue then shows the patient by id.

**Consumer Logic:**

```
1. Extract prescriptionId from event
2. INSERT INTO prescription ... ON CONFLICT (prescription_id) DO NOTHING
3. If 0 rows inserted → duplicate; ACK and exit
4. If 1 row inserted → prescription queued as PENDING; notify PHARMACY role users
```

**Idempotency:** Duplicate events are silently dropped via `ON CONFLICT DO NOTHING`. This protects against at-least-once delivery guarantees from the event bus (SRS-INT-28).

---

## Published Events

### `pharmacy.drug.dispensed`

**Source:** Pharmacy Service  
**Consumers:** Notification Service, Audit Service  
**Trigger:** Successful dispense action via `POST /api/prescriptions/{id}/dispense`

**Schema:**

```json
{
  "eventId": "uuid",
  "eventType": "pharmacy.drug.dispensed",
  "timestamp": "ISO 8601",
  "source": "pharmacy-service",
  "data": {
    "prescriptionId": "uuid",
    "dispenseId": "uuid",
    "status": "DISPENSED | PARTIALLY_DISPENSED",
    "dispensedBy": "uuid",
    "dispensedAt": "ISO 8601",
    "items": [
      {
        "drugId": "uuid",
        "quantityDispensed": 30,
        "stockAfter": 70
      }
    ]
  }
}
```

---

### `pharmacy.stock.low`

**Source:** Pharmacy Service  
**Consumers:** Notification Service  
**Trigger:** `drug_inventory.current_stock` drops at or below `drug.minimum_stock_level` after a dispense or adjustment (FR-PHA-05)

**Schema:**

```json
{
  "eventId": "uuid",
  "eventType": "pharmacy.stock.low",
  "timestamp": "ISO 8601",
  "source": "pharmacy-service",
  "data": {
    "drugId": "uuid",
    "drugName": "string",
    "currentStock": 5,
    "minimumStockLevel": 20,
    "alertSentTo": ["PHARMACY", "ADMIN"]
  }
}
```

**Note:** PHI is not included in this event. `patientId` and prescription details are explicitly excluded.

---

### `pharmacy.stock.received`

**Source:** Pharmacy Service  
**Consumers:** Audit Service  
**Trigger:** `POST /api/inventory/receive`

```json
{
  "eventId": "uuid",
  "eventType": "pharmacy.stock.received",
  "timestamp": "ISO 8601",
  "source": "pharmacy-service",
  "data": {
    "movementId": "uuid",
    "drugId": "uuid",
    "quantity": 200,
    "stockAfter": 250,
    "receivedBy": "uuid"
  }
}
```

---

## Event Versioning

All events follow the naming convention `<domain>.<entity>.<action>.v<N>` (SRS-INT-25):

- Schema changes that add optional fields: increment minor only; no version bump
- Breaking changes (remove field, change type): bump version (`v1` → `v2`)
- Old version must remain supported for one release cycle while consumers migrate

---

## Event Bus Configuration

| Setting | Value |
|---------|-------|
| Delivery guarantee | At-least-once |
| Deduplication | Consumer-side (prescriptionId idempotency key) |
| Retry policy | 3 retries with exponential backoff |
| Dead-letter queue | `pharmacy.dlq` for unprocessable events |
| Event retention | 7 days |
