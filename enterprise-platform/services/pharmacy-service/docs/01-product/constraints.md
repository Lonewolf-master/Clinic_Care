# Constraints — M5 Pharmacy and Inventory Management

**Sources:** ClinicCare SRS v1.0 §13 (Assumptions, Dependencies, Constraints), §9, §12

---

## Technical Constraints

### NFR-PERF-01 — API Response Time
All Pharmacy Service API endpoints SHALL respond within **2 seconds** under a load of 20 concurrent users.

> Verification: load test with TC-PERF-001.

### NFR-SEC-01 — JWT Authentication Required
All API endpoints SHALL require a valid JWT. No anonymous access.

### NFR-SEC-02 — Role-Based Authorization
Every endpoint SHALL enforce role-based authorization at both the API Gateway and the Pharmacy Service itself.

| Endpoint | Allowed Roles |
|----------|--------------|
| `GET /api/prescriptions` | PHARMACY, ADMIN |
| `POST /api/prescriptions/{id}/dispense` | PHARMACY |
| `GET /api/inventory` | PHARMACY, ADMIN |
| `POST /api/drugs` (formulary create) | ADMIN |
| `PUT /api/drugs/{id}` (formulary edit) | ADMIN |
| `POST /api/inventory/receive` (stock receipt) | PHARMACY, ADMIN |

### SRS-SEC-07 — Android SQLite Encryption
Drug catalogue and prescription cache on the Android tablet SHALL use SQLCipher encryption. Key derived from device credentials; never stored in plain text.

### SRS-SEC-12 — PHI Not in Error Responses
Patient PII and PHI SHALL NOT appear in application error messages returned to clients. Error responses include only: drug name, stock level, and non-PHI prescription metadata.

### SRS-INT-23 — No Direct Database Cross-Access
Pharmacy Service SHALL NOT query the Clinical Service's database directly. Prescription data reaches Pharmacy only through the event bus (`prescription.created`) and the API Gateway.

### SRS-INT-25 — Versioned Event Schema
The `prescription.created` event SHALL use a versioned schema: `prescription.created.v1`. Breaking changes increment the version.

### SRS-INT-28 — Idempotent Event Consumers
The Pharmacy Service's `prescription.created` consumer SHALL be idempotent: re-delivery of the same event SHALL NOT create duplicate prescription records.

---

## Infrastructure Constraints

### SRS-CON-01 — LAN WiFi Required for Real-Time Sync
Android tablets require stable LAN WiFi for real-time prescription updates. Without connectivity:
- Drug catalogue is served from local SQLite cache (read-only)
- Prescriptions queued from last sync are visible; new ones require sync

### SRS-CON-02 — On-Premises Server
The Pharmacy Service runs on the facility's local server. No cloud hosting assumed. All communication is LAN-based with HTTPS.

### SRS-CON-03 — Android 10+
Android tablets running Android ≥ 10 (API 29). Minimum recommended: Android 12.

### SRS-CON-06 — Power Supply
System relies on stable power. SRS-CON-06 notes the risk of power interruptions; UPS/generator confirmation required.

---

## Scope Constraints

### Procurement Out of Scope
SRS §4.5 explicitly states: *"Inventory procurement: Stock alerts only; PO workflow out of scope."* The Pharmacy Service generates alerts; it does not raise purchase orders or communicate with external suppliers.

### Single Facility
Inventory is single-facility only. Multi-location stock management is not in scope for this version.

### Controlled Substances
The `isControlledSubstance` flag is captured in the formulary but no additional handling (dual-sign dispensing, DEA reporting) is specified in SRS v1.0. Flag is recorded for future use.

---

## Legal/Regulatory Constraints

### SRS-CON-13 — Cameroon Law No. 2010/012
The system shall be developed in consideration of Cameroon Law No. 2010/012 on Cybersecurity and Cybercrime. Full legal compliance verification SHALL be conducted with qualified legal counsel before production launch.

**Pharmacy-specific implication:** Drug dispensing records containing patient identifiers are PHI. Encryption at rest (SRS-SEC-06) and strict role-based access (NFR-SEC-02) are mandatory.

---

## Assumptions

| ID | Assumption | Impact if False |
|----|-----------|----------------|
| SRS-CON-01 | Stable LAN WiFi available | Tablets cannot receive new prescriptions without connectivity |
| A-PHA-01 | Drug catalogue is pre-loaded before go-live | Pharmacy staff cannot dispense until formulary is configured |
| A-PHA-02 | Initial stock levels are entered by Admin before first use | Inventory will show 0 for all drugs until opened |
| A-PHA-03 | Prescription items reference `drugId` from the formulary | Orphan drugIds would prevent stock linkage |
