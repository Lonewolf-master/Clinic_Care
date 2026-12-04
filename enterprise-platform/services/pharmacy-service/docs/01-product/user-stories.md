# User Stories — M5 Pharmacy and Inventory Management

**Primary Actor:** Pharmacy Staff  
**Secondary Actor:** Admin

---

## Prescription Workflow

### US-PHA-01 — View incoming prescriptions

**As a** Pharmacy Staff member,  
**I want to** see all prescriptions with PENDING status as soon as a doctor creates them,  
**so that** I can begin preparing medication without delay.

**Maps to:** FR-PHA-01  
**Notes:**
- Prescriptions arrive via `prescription.created` event; no manual refresh needed
- List shows: patient name, patient ID, prescribing doctor, encounter date, all items
- Default view filtered to PENDING; can switch to DISPENSED / PARTIALLY_DISPENSED

---

### US-PHA-02 — Dispense a full prescription

**As a** Pharmacy Staff member,  
**I want to** mark a prescription as fully dispensed and record the quantities and batch numbers I issued,  
**so that** the patient record and billing system reflect exactly what was given.

**Maps to:** FR-PHA-02  
**Notes:**
- Dispense record captures: my staff ID, timestamp, quantity dispensed, batch number (if applicable)
- Stock decrements automatically; I should not need to manually adjust inventory
- Prescription status moves to DISPENSED

---

### US-PHA-03 — Partially dispense when stock is low

**As a** Pharmacy Staff member,  
**I want to** dispense available quantities when I do not have enough stock for a full prescription,  
**so that** the patient receives partial medication immediately while the shortage is recorded.

**Maps to:** FR-PHA-02  
**Notes:**
- I specify the actual quantity I am dispensing per item
- System marks prescription PARTIALLY_DISPENSED
- Remaining items or quantities remain in PENDING state for follow-up

---

### US-PHA-04 — Check current stock before dispensing

**As a** Pharmacy Staff member,  
**I want to** see the current stock level of each drug before I dispense,  
**so that** I know if I need to partially dispense or offer an alternative.

**Maps to:** FR-PHA-03  
**Notes:**
- Stock levels are real-time (updated on each dispense)
- Visible in inventory list: `GET /api/inventory`

---

### US-PHA-05 — See a clear error when stock is zero

**As a** Pharmacy Staff member,  
**I want to** receive a clear error message identifying which drug has zero stock when I try to dispense it,  
**so that** I can immediately offer the patient alternatives (partial fill or substitution).

**Maps to:** FR-PHA-05, SRS-BRL-05  
**Notes:**
- Error names the drug and states: current stock = 0
- System suggests: partial fill (other items), substitution options
- I cannot override this rule; zero-stock dispensing is prohibited

---

### US-PHA-06 — Receive a low-stock alert

**As a** Pharmacy Staff member,  
**I want to** receive an in-app alert when any drug falls below its minimum stock level,  
**so that** I can proactively inform the admin to initiate procurement before stock runs out.

**Maps to:** FR-PHA-04  
**Notes:**
- Alert appears in my in-app notification area
- Alert threshold is per drug, configured by Admin
- Alert triggers after each dispense that pushes stock below threshold

---

### US-PHA-07 — View stock movement history

**As a** Pharmacy Staff member,  
**I want to** see the complete stock movement history for any drug (dispensings, receipts, adjustments),  
**so that** I can verify stock accuracy and investigate discrepancies.

**Maps to:** FR-PHA-03  
**Notes:**
- Each movement shows: type, quantity, reason, user, timestamp

---

## Admin Stories

### US-PHA-08 — Add a drug to the formulary

**As an** Admin,  
**I want to** add a new drug to the drug catalogue with all its details (generic name, brand name, unit, category, dosage forms, controlled substance flag),  
**so that** pharmacy staff can dispense it and stock can be tracked.

**Maps to:** FR-PHA-06

---

### US-PHA-09 — Set a low-stock threshold per drug

**As an** Admin,  
**I want to** configure the minimum stock level for each drug individually,  
**so that** alerts trigger at the right time for fast-moving and slow-moving drugs respectively.

**Maps to:** FR-PHA-04, FR-PHA-06

---

### US-PHA-10 — Deactivate a drug

**As an** Admin,  
**I want to** deactivate a drug that is no longer in use,  
**so that** pharmacy staff cannot accidentally dispense it, while historical records referencing it are preserved.

**Maps to:** FR-PHA-06  
**Notes:**
- Deactivation sets `isActive = false`; drug remains in database for historical integrity
- Inactive drugs do not appear in dispense dropdowns

---

### US-PHA-11 — Record stock receipt

**As an** Admin or Pharmacy Staff member,  
**I want to** record a new stock receipt (delivery from supplier) with quantity and reason,  
**so that** the inventory reflects the correct stock level immediately.

**Maps to:** FR-PHA-03  
**Notes:**
- Movement type: `RECEIVED`
- Requires reason (free text, e.g., "Monthly delivery — batch #123")
