# Service Overview — Pharmacy and Inventory Management (M5)

## Module Identity

| Attribute | Value |
|-----------|-------|
| Module ID | M5 |
| Module Name | Pharmacy and Inventory Management |
| Microservice | Pharmacy Service |
| Sprint | Sprint 5 |
| SRS Source | ClinicCare SRS v1.0 §4.5 |

---

## Purpose

The Pharmacy Service manages the dispensing workflow from prescription receipt through medication handoff, together with the drug inventory that makes dispensing possible. It is a consumer of prescriptions produced by the Clinical Service and a supplier of dispense records consumed by the Billing Service.

The service sits between clinical care (prescribing) and financial processing (billing) in the patient encounter flow:

```
Doctor (Clinical Svc) ──prescription.created──▶ Pharmacy Svc ──dispense record──▶ Billing Svc
```

---

## Primary Actor

**Pharmacy Staff**

- Views incoming prescriptions from the EMR (via event bus → Pharmacy Service)
- Checks stock availability before dispensing
- Dispenses medications and records batch number and quantity
- Manages drug inventory: receives new stock, records adjustments
- Receives low-stock in-app alerts when any drug falls below threshold
- Accesses the system via Android tablet (primary) or desktop browser (secondary)

**Admin** (secondary)

- Configures drug catalogue (formulary): add, edit, deactivate drugs
- Sets low-stock thresholds per drug
- Receives low-stock alerts alongside Pharmacy Staff

---

## Scope (Sprint 5)

### In Scope

| Feature | SRS Ref |
|---------|---------|
| Prescription receipt and display from Clinical module | FR-PHA-01 |
| Medication dispensing against prescription (full and partial) | FR-PHA-02 |
| Real-time drug inventory with stock-movement audit trail | FR-PHA-03 |
| Low-stock alert (configurable per drug, in-app) | FR-PHA-04 |
| Zero-stock dispensing prevention hard rule | FR-PHA-05 |
| Drug catalogue (formulary) CRUD | FR-PHA-06 |
| Offline: prescription view, drug catalogue read | SRS §7.1 |

### Out of Scope (Sprint 5)

| Feature | Note |
|---------|------|
| Purchase order / procurement workflow | Stock alerts only; PO out of scope (SRS §4.5) |
| Automated reorder | Deferred |
| Prescription barcode scanning | Not specified in SRS v1.0 |
| Multi-location inventory | Single-facility only |
| Drug interaction checking | Not specified in SRS v1.0 |

---

## System Context

The Pharmacy Service runs as a standalone Node.js microservice on the facility's local server. It is reachable by all clients (Android tablet, desktop browser) through the API Gateway.

```
Android Tablet  ──HTTPS──▶  API Gateway  ──▶  Pharmacy Service  ──▶  PostgreSQL
Desktop Browser ──HTTPS──▶  API Gateway  ──▶  Pharmacy Service

Event Bus  ──prescription.created──▶  Pharmacy Service
Pharmacy Service  ──▶  Event Bus  ──low.stock.alert  (optional internal event)
```

### Dependencies

| Dependency | Type | Criticality |
|-----------|------|-------------|
| Clinical Service | Async event (`prescription.created`) | Required for core workflow |
| API Gateway | JWT validation, routing | Required |
| PostgreSQL | Primary data store | Required |
| Event Bus (RabbitMQ / Redis) | Message delivery | Required |
| Android Sync | Offline catalogue & prescription cache | Required for tablet use |

---

## Non-Functional Targets (from SRS)

| Attribute | Target | Reference |
|-----------|--------|-----------|
| API response time | ≤ 2 s under 20 concurrent users | NFR-PERF-01 |
| Offline availability | Drug catalogue + pending prescriptions | SRS §7.1 |
| Test coverage | ≥ 80% unit line coverage | SRS-VER-01 |
| Data retention | Audit-compliant; stock movements non-deletable | SRS-SEC-10 |
