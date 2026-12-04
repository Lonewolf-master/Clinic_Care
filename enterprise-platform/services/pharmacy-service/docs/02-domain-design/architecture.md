# Architecture — M5 Pharmacy Service

**Source:** ClinicCare SRS v1.0 §5, §6, §7

---

## System Placement

The Pharmacy Service is one microservice in the ClinicCare on-premises system. All services run on the facility's local server and communicate over LAN.

```
┌─────────────────────────────────────────────────────────────────────┐
│                        ClinicCare Local Server                      │
│                                                                     │
│  ┌─────────────┐   ┌──────────────┐   ┌────────────────────────┐  │
│  │   Clinical  │──event.bus──▶   │  Pharmacy Service (M5)     │  │
│  │   Service   │   │  (RabbitMQ/  │   │                        │  │
│  │   (M3)      │   │   Redis)     │   │  ┌──────────────────┐  │  │
│  └─────────────┘   └──────────────┘   │  │  Prescription    │  │  │
│                                       │  │  Controller      │  │  │
│  ┌─────────────┐                      │  ├──────────────────┤  │  │
│  │  Billing    │◀──dispense records── │  │  Inventory       │  │  │
│  │  Service    │                      │  │  Controller      │  │  │
│  │   (M6)      │                      │  ├──────────────────┤  │  │
│  └─────────────┘                      │  │  Drug Catalogue  │  │  │
│                                       │  │  Controller      │  │  │
│  ┌─────────────┐                      │  ├──────────────────┤  │  │
│  │   Identity  │◀──JWT validation──   │  │  Business Rules  │  │  │
│  │   Service   │                      │  │  (BRL-05 etc.)   │  │  │
│  └─────────────┘                      │  ├──────────────────┤  │  │
│                                       │  │  Event Consumer  │  │  │
│  ┌─────────────┐                      │  │  (prescription   │  │  │
│  │  API        │──authenticated───▶   │  │   .created)      │  │  │
│  │  Gateway    │   REST                └──────────────────────┘  │  │
│  └─────────────┘                   │                              │  │
│        ▲                           │  PostgreSQL                  │  │
│        │                           │  pharmacy_db                 │  │
│  Desktop / Tablet                  └────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Internal Component Structure

```
pharmacy-service/
├── src/
│   ├── config/               # Env config, feature flags
│   ├── controllers/
│   │   ├── prescriptionController.js
│   │   ├── inventoryController.js
│   │   └── drugController.js
│   ├── services/
│   │   ├── prescriptionService.js      # FR-PHA-01, FR-PHA-02 logic
│   │   ├── inventoryService.js         # FR-PHA-03, FR-PHA-04 logic
│   │   ├── drugService.js              # FR-PHA-06 logic
│   │   └── businessRules.js            # SRS-BRL-05, BRL-12, BRL-13
│   ├── events/
│   │   └── prescriptionCreatedConsumer.js  # Idempotent consumer
│   ├── repositories/
│   │   ├── prescriptionRepository.js
│   │   ├── dispenseRepository.js
│   │   ├── drugRepository.js
│   │   └── stockMovementRepository.js
│   ├── middleware/
│   │   ├── authMiddleware.js           # JWT validation
│   │   └── rbacMiddleware.js           # Role enforcement
│   └── migrations/                     # Flyway-managed SQL
├── tests/
│   ├── unit/
│   ├── api/
│   └── integration/
└── package.json
```

---

## Communication Patterns

### Inbound (Pharmacy Service receives)

| Source | Pattern | Trigger | Protocol |
|--------|---------|---------|---------|
| Clinical Service | Async Event | Doctor creates prescription | Event bus (`prescription.created.v1`) |
| API Gateway | Sync REST | Pharmacy staff actions | HTTPS + JWT |

### Outbound (Pharmacy Service sends)

| Destination | Pattern | Trigger | Protocol |
|------------|---------|---------|---------|
| Event Bus | Async Event | Stock falls below threshold | `low.stock.alert.v1` (optional) |
| PostgreSQL | Direct write | All state changes | TCP (internal) |

---

## Data Flow — Prescription Dispense

```
1. Doctor creates prescription in Clinical Service
   ↓
2. Clinical Service publishes prescription.created.v1 to event bus
   ↓
3. Pharmacy Service event consumer receives event
   - Deduplicates by prescriptionId (idempotent)
   - Stores prescription record in pharmacy_db
   ↓
4. Pharmacy Staff views PENDING prescriptions via GET /api/prescriptions?status=PENDING
   ↓
5. Pharmacy Staff submits dispense POST /api/prescriptions/{id}/dispense
   ↓
6. Pharmacy Service:
   a. Validates JWT + PHARMACY role
   b. Loads prescription from pharmacy_db
   c. For each item: check stock level (SRS-BRL-05)
   d. Opens DB transaction:
      - Insert dispense_record rows
      - Update stock via atomic decrement (SRS-BRL-12)
      - Insert stock_movement rows (type=DISPENSED)
      - Update prescription.status
      - Check if any drug now ≤ minimumStockLevel → emit alert
   e. Commit transaction
   ↓
7. Response 200 with dispense summary
   ↓
8. Billing Service generates invoice using dispense record
```

---

## Deployment Notes

- Runs as a Docker container on the local server
- Exposes HTTP (not public; behind API Gateway)
- Database: Dedicated `pharmacy_db` schema in shared PostgreSQL instance
- Scales to single instance (single-facility, low concurrent load)
- Logs to stdout; aggregated by central log collector (no PHI in logs — SRS-ERR-08)
