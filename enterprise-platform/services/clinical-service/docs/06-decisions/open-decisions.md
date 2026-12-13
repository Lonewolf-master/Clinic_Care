# Open Decisions — Clinical/EMR Service (M3)

> Items that require a decision before or during implementation. Each entry states the question, the options considered, and the current status.

---

## OD-CLN-001 — Primary Diagnosis Conflict Resolution on Offline Sync

**Status:** Open  
**Affects:** FR-CLN-03, FR-CLN-05 (offline), `02-domain-design/state-machines.md`

**Question:**  
If two users (e.g., doctor on Android offline + nurse on web) each set a different ICD-10 code as `isPrimary = true` on the same encounter, which record wins on sync?

**Options:**
1. **Last-write wins** — the most recently synced record's `isPrimary` flag overwrites the other. Simple, but could silently overwrite a doctor's clinical decision.
2. **Author wins** — only the DOCTOR who owns the encounter can set `isPrimary`; nurse attempts are rejected. Safest, but requires role enforcement at the conflict-merge layer.
3. **Manual resolution required** — flag both as a conflict and block encounter finalisation until the authoring doctor resolves it. Consistent with SRS-INT-33 (manual resolution for clinical fields), but adds UI complexity.

**Recommendation:** Option 3 (manual resolution), consistent with SRS-INT-33 which specifies that clinical fields require manual resolution by the authoring doctor.

---

## OD-CLN-002 — Vital Signs Storage: Encounter Columns vs Separate Table

**Status:** Decided (separate table)  
**Affects:** `02-domain-design/database-schema.md` (V003.002)

**Question:**  
Should vital signs be stored as columns on the `encounter` table or as a separate `vital_signs` table?

**Decision:** Separate `vital_signs` table (implemented in V003.002).

**Rationale:**
- Multiple vital sign recordings per encounter are possible (e.g., initial + post-treatment).
- Separate table allows recording timestamp and recorder user ID per entry.
- Keeps `encounter` table focused on the SOAP note structure.
- Generated BMI column (`GENERATED ALWAYS AS ... STORED`) works naturally in a dedicated table.

---

## OD-CLN-003 — ICD-10 Catalogue Update Mechanism

**Status:** Open  
**Affects:** FR-CLN-03, `03-interfaces/integrations.md`, SRS-CON-01 (no internet)

**Question:**  
The ICD-10 catalogue is bundled with the application (SRS §6: no internet dependency). How should catalogue updates be delivered when WHO publishes a new ICD-10 release?

**Options:**
1. **Application update** — new ICD-10 data ships with each application version. Simple, but ties catalogue updates to app release cycles.
2. **Separate catalogue package** — the catalogue is a versioned file/DB deployed independently of the app binary. Faster updates, but adds a deployment artefact.
3. **Admin-upload** — a system administrator uploads the new catalogue file via an admin endpoint. Flexible for on-premises environments.

**Recommendation:** Decide before first production deployment. Option 1 is simplest for v1.0 scope; Option 2 or 3 for subsequent releases.

---

## OD-CLN-004 — Offline Sync Conflict Resolution UI

**Status:** Open  
**Affects:** FR-CLN-03 (offline), SRS-INT-33, `02-domain-design/workflows.md` (WF-CLN-03)

**Question:**  
SRS-INT-33 specifies that clinical field conflicts (SOAP, diagnoses) require manual resolution by the authoring doctor. What does the conflict resolution UI look like on the Android app?

**Options:**
1. **Side-by-side diff view** — show the offline version and the server version side by side; doctor selects which to keep per field.
2. **Last-edit wins with notification** — auto-merge non-conflicting fields; notify doctor of any overwritten clinical fields.
3. **Block sync until resolved** — prevent encounter from syncing until doctor explicitly resolves each conflict in a review screen.

**Recommendation:** To be decided by UX design. Option 3 is safest for clinical data integrity and aligns with SRS-INT-33.

---

## OD-CLN-005 — Prescription Items Schema Evolution

**Status:** Open  
**Affects:** FR-CLN-05, `02-domain-design/database-schema.md` (V003.004)

**Question:**  
Prescription `items` are stored as a JSONB array. As the system matures, additional item fields may be needed (e.g., dispense instructions, substitution flag). How should schema evolution be handled?

**Options:**
1. **JSONB remains flexible** — no migration needed for new fields; application layer validates shape. Easy to evolve, but no DB-level constraint on new fields.
2. **Migrate to relational `prescription_item` table** — normalise items into a child table when field count grows. Stronger constraints, but requires a migration and API change.
3. **JSONB with a JSON Schema validator trigger** — add a PostgreSQL trigger that validates items against a JSON Schema. Keeps JSONB flexibility with DB-level enforcement.

**Recommendation:** Start with Option 1 (JSONB). Re-evaluate at the point where more than 2–3 new required fields are needed. Document the JSONB shape in `data-model.md` to serve as the informal schema contract.

---

## OD-CLN-008 — Admin read access to encounters

**Status:** Open — interim behaviour implemented 2026-12-05, pending Product Owner / Architect confirmation.
**Context:** The RBAC matrix lets ADMIN read encounters and unlock them. identity-svc's default ADMIN profile excludes
patient-level data (PR #27), so it grants `UNLOCK_ENCOUNTER` but not `VIEW_ENCOUNTER`.
**Interim behaviour:** an Admin can unlock a finalized encounter (with a reason, audited) by id, but cannot read or list
encounters unless the account also holds a DOCTOR or NURSE profile.
**Options:** (A) keep it; (B) add `VIEW_ENCOUNTER` to the ADMIN profile (every read is audited as `ENCOUNTER_VIEWED`);
(C) a narrower "encounter header" read for Admins (no SOAP text) so they can find the encounter to unlock.
**Decision needed from:** Product Owner / Architect.

## OD-CLN-009 — Local patient copy fed by PatientService events

**Status:** Open — design chosen by the user on 2026-12-13; blocked on the PatientService owners (PatientService OD-08). Nothing is implemented.
**SRS Reference:** SRS-BRL-02, FR-CLN-05, SRS-INT-21, SRS-INT-28; related OD-CLN-006, pharmacy-service OD-PHA-007.
**Context:** production leaves `PATIENT_SVC_URL` empty (OD-CLN-006), so encounters are created without the SRS-BRL-02 active-patient check, and `prescription.created.v1` carries no patient name (OD-PHA-007). PatientService now accepts identity-svc tokens, so a live call per request would work. But making encounter creation fail closed on a live call would make clinical-svc unable to open encounters whenever PatientService is down. The user chose to avoid that coupling.
**Chosen design (pending PatientService approval):**
- clinical-svc keeps its own patient table: patient id, name (encrypted with the PHI key, like other clinical patient data) and status.
- PatientService events (`patient.registered`, `patient.updated`, including the deactivation event with `changedFields: ['status']`) carry only the patient id and the changed fields, not names. clinical-svc is notified and then fetches name and status from a new service-only PatientService endpoint, retrying while PatientService is down. Names stay out of events, in line with PatientService's metadata-only rule.
- Encounter creation checks the local table. For a patient not yet in it (e.g. registered seconds before), clinical-svc asks PatientService once, then stores the result. Encounters for known patients never depend on PatientService being up.
- Prescriptions take the patient name from the local table, so `prescription.created.v1` carries it (OD-PHA-007 option B).
- A one-time load fills the table with existing patients.
**Needs from PatientService (its owners' decision, OD-08):** approve clinical-svc as an event consumer; forward the patient id and changed fields in the event envelope (today `data` is empty and events are `UNROUTED`); add a service-only read of name and status.
**Still to decide when built:** the one-time load mechanism, and the live check's behaviour while PatientService is down for a patient not yet known (fail closed as SRS-BRL-02 requires, or create unverified as today).
**Decision needed from:** PatientService owners and Architect (event consumer and endpoint); the user confirms implementation once approved.

## Implementation notes (clinical-svc batch 1)

- OD-CLN-001: online, a new primary demotes the previous one (one transaction). The offline-sync case is still open.
- OD-CLN-002: separate `vital_signs` table chosen (several readings per encounter).
- OD-CLN-003: bundled starter catalogue in `src/data/icd10.js`; update mechanism still open.
- OD-CLN-005: option 1 (JSONB, validated in the application, 1–50 items by CHECK).
- New: OD-CLN-006 (Patient Service tokens) and OD-CLN-007 (appointment lookup); see `../implementation-status.md`.

## Implementation notes (clinical-svc batch 2)

- `prescription.created.v1` carries no `patientName` (OD-CLN-006). pharmacy-svc was changed to accept it without one: see pharmacy-service OD-PHA-007 (interim, decided by the developer 2026-12-05, pending Product Owner / Architect confirmation).
- OD-CLN-005: option 1 kept; items need a formulary `drugId` because the pharmacy consumer requires it.
