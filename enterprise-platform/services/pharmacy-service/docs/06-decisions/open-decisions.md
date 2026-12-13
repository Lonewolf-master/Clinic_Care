# Open Decisions — M5 Pharmacy and Inventory Management

---

## Decision Log

### OD-PHA-001: Partial Dispense Quantity Strategy

**Status:** Open  
**Priority:** High — affects dispensing UX  
**SRS Reference:** FR-PHA-02, SRS-BRL-05

**Context:** When a prescription item requests 30 tablets but only 5 are in stock, partial dispense is permitted (stock > 0). The SRS does not define whether the system should:

- **Option A:** Automatically dispense all available stock (5 tablets)
- **Option B:** Prompt the pharmacy staff to enter the quantity they want to partially dispense (must be ≤ available stock)
- **Option C:** Reject entirely and require ADMIN override to allow partial dispense

**Recommendation:** Option A for MVP; Option B as enhancement for clinical accuracy  
**Decision needed from:** Clinical Lead, Pharmacy Head  
**Deadline:** Before Sprint 5 implementation

---

### OD-PHA-002: Offline Partial Dispense Deferral

**Status:** Open  
**Priority:** Medium  
**SRS Reference:** FR-PHA-04 (offline), SRS §7.1

**Context:** Dispensing is NOT supported offline (requires real-time stock check per SRS §7.1). However, the SRS allows prescription *viewing* offline. If a patient presents at the pharmacy when the server is unreachable:

- **Option A:** Show prescription as read-only; block dispense; display "Server required for dispensing"
- **Option B:** Queue the dispense action offline and sync when reconnected (risk: stock over-commitment)
- **Option C:** Allow emergency override with a paper-based fallback

**Recommendation:** Option A is safest and consistent with SRS §7.1  
**Decision needed from:** Pharmacy Head, Clinical Lead  
**Deadline:** Before Sprint 5

---

### OD-PHA-003: Controlled Substance Workflow

**Status:** Open  
**Priority:** Medium  
**SRS Reference:** FR-PHA-01 (drug.isControlledSubstance field exists)

**Context:** The SRS includes an `isControlledSubstance` boolean on the drug entity but does not define additional workflow requirements for controlled substances (e.g., double-sign-off, enhanced audit logging, quantity limits). The field is in the schema but unused beyond storage.

**Decision needed:** Define the controlled substance workflow for a future sprint, or leave as a placeholder for now.  
**Decision needed from:** Regulatory Compliance, Pharmacy Head  
**Deadline:** Before Sprint 6 (not blocking Sprint 5)

---

### OD-PHA-004: Prescription Cancellation Flow

**Status:** Open  
**Priority:** Medium  
**SRS Reference:** SM-PHA-01 (CANCELLED is a valid terminal state)

**Context:** The state machine allows `PENDING → CANCELLED` but the SRS does not specify:
- Who can cancel (PHARMACY role, ADMIN role, or Clinical Service via event?)
- Whether cancelled prescriptions can be un-cancelled
- What happens to any partially dispensed items if a prescription is cancelled mid-dispense

**Recommendation:** Only PHARMACY and ADMIN roles can cancel PENDING prescriptions; CANCELLED is terminal; partial dispense prevents cancellation (must fully dispense remaining items or leave as PARTIALLY_DISPENSED).  
**Decision needed from:** Clinical Lead, Pharmacy Head  
**Deadline:** Before Sprint 5

---

### OD-PHA-005: Drug Category Taxonomy

**Status:** Open  
**Priority:** Low  
**SRS Reference:** `drug.category` field (free text)

**Context:** `drug.category` is currently a free-text VARCHAR(100). This can lead to inconsistencies (e.g., "Antibiotic" vs "Antibiotics" vs "Anti-infective"). Options:

- **Option A:** Keep free text; validate at the UI layer with an autocomplete
- **Option B:** Enumerate allowed categories in a lookup table with its own CRUD API
- **Option C:** Use an external drug classification standard (e.g., ATC codes)

**Recommendation:** Option A for Sprint 5 MVP; Option B as a Sprint 6 enhancement  
**Decision needed from:** Pharmacy Head  
**Deadline:** Not blocking Sprint 5

---

### OD-PHA-006: Low-Stock Alert Delivery Channel

**Status:** Open  
**Priority:** Low  
**SRS Reference:** FR-PHA-05 (in-app notification to PHARMACY + ADMIN roles)

**Context:** The SRS specifies in-app notifications only. Future question: should low-stock alerts also be sent via SMS or email for critical drugs when pharmacy staff are not logged in?

**Decision needed from:** Facility Management  
**Deadline:** Post-Sprint 5 backlog item

### OD-PHA-007: Patient name in prescription.created.v1

**Status:** Open — interim behaviour implemented (decided by the developer on 2026-12-05, pending Product Owner / Architect confirmation)
**Priority:** Medium
**SRS Reference:** FR-PHA-01, FR-CLN-05, SRS-INT-28; related OD-CLN-006

**Context:** events.md listed `patientName` as required, but clinical-svc (the producer) stores only `patientId` and cannot look the name up while OD-CLN-006 (Patient Service token mismatch) is open. Every prescription event would have been rejected and dead-lettered.

**Interim behaviour:** `patientName` is optional; `prescription.patient_name` is nullable (migration 004). The queue shows the patient by id when no name was sent.

**Frontend (2026-12-13, decided by the user):** the pharmacy workspace queue does not look names up (option A is not used there), because each lookup is logged by PatientService as a PATIENT_VIEW. A row without a name shows "Name not on prescription" and a short patient ID. The patient record is read only when a prescription is opened, for the identity check before hand-over. The user prefers option B: clinical-svc should resolve and send the name, as a separate change. The OD-CLN-006 blocker may be outdated: PatientService now also verifies identity-svc RS256 tokens (`src/lib/tokens.js`).

**Options for the final decision:** (A) keep it optional and have the pharmacy UI look the name up in the Patient Service; (B) clinical-svc resolves and sends the name once OD-CLN-006 is fixed, then make it required again; (C) the prescribing doctor's client sends the name with the prescription.

**Decision needed from:** Product Owner / Architect

---

### OD-PHA-008: Doctor read access to the formulary

**Status:** APPROVED by the user on 2026-12-13
**SRS Reference:** FR-PHA-06, FR-CLN-05; FRS §role matrix (Doctor: "Pharmacy (prescribe)")

**Context:** The clinical workspace's Prescribe screen searches `GET /api/v1/drugs` to pick a drug by name, but `VIEW_FORMULARY` was PHARMACY and ADMIN only, so doctors had to type the formulary drug ID (a UUID).

**Decision:** The default DOCTOR profile gets `VIEW_FORMULARY` (read only). identity-svc grants it (catalogue and migration 020) and pharmacy-svc allows the DOCTOR role for it (`src/auth/roles.js`); both checks are required. `MANAGE_FORMULARY`, inventory, the prescriptions queue, dispensing and cancellation stay with PHARMACY and ADMIN. The drug record carries no stock count or price. DOCTOR is an explicit-grant role for this action (`EXPLICIT_GRANT_ONLY` in `src/auth/roles.js`): a DOCTOR token without a signed `permissions` claim is refused, so the legacy role-only fallback still covers PHARMACY and ADMIN but never doctors. In the frontend, `VIEW_FORMULARY` alone does not show the Pharmacy home card or open the Pharmacy portal for doctors: they use the formulary only from the Prescribe screen. Pharmacy and Admin staff whose other pharmacy codes were denied can still open the portal's catalogue read actions.

---

## Implementation notes (batch 1, [PROPOSED] — confirm with the Product Owner)

- **Low-stock alert frequency.** `pharmacy.stock.low.v1` is raised when a drug *enters* the low state (stock ≤ threshold, threshold > 0), not on every later movement while it stays low. It fires again after the drug is replenished above the threshold and drops back. Raising a threshold above current stock also raises it.
- **Threshold 0** means "no alert" (FR-PHA-06 default).
- **Adjustment sign convention.** `POST /inventory/adjust` takes the signed change to stock (as stored in the history). EXPIRED and DAMAGED must be negative; ADJUSTED may be either sign.
- **Movement size guard.** One movement is limited to ±1 000 000 units (technical overflow guard, not a business rule).
- **Inactive drugs** accept no stock movements (SM-PHA-03 read as covering receipts and write-offs too).

## Implementation status of the open decisions ([PROPOSED] — the recommended options are implemented until the named owners decide)

| Decision | Implemented as | Where |
|---|---|---|
| OD-PHA-001 | Option A, with B as the input: staff send `quantityDispensed`; if stock is lower but above 0, the available stock is dispensed and the shortfall reported; zero stock rejects that item (SRS-BRL-05). | dispense (batch 2) |
| OD-PHA-002 | Option A: dispensing is a server call with a real-time stock check; nothing is queued offline. | by design |
| OD-PHA-003 | Not decided: the flag is stored, returned, and copied into dispense audit details; no extra workflow. | — |
| OD-PHA-004 | Recommendation: PHARMACY or ADMIN cancel a PENDING prescription; CANCELLED is terminal; PARTIALLY_DISPENSED cannot be cancelled. | cancel (batch 2) |
| OD-PHA-005 | Option A: free text, filtered case-insensitively; `GET /api/v1/drugs/categories` lists categories in use for UI autocomplete. | formulary |
| OD-PHA-006 | Out of scope: the service publishes `pharmacy.stock.low.v1`; channels belong to the Notification Service. | — |
