# Service Overview — Module M2 (Appointment & Queue Management)

**Module ID:** M2  
**Service Name:** Appointment Service (`appointment-svc`)  
**Database Schema:** `appointment_svc` (PostgreSQL — shared instance, private schema)  
**Primary Users:** Nurses, Administrators, Doctors (and Cashier read-only calendar view per SRS)  
**Clients:** 10-inch Android tablets and desktop/web browsers on the clinic LAN via API Gateway  

---

## 1. Mission & Purpose

Module M2 is the front-door operational workflow for every patient visit at **Santé Plus Polyclinic** (Bamenda, Cameroon). Both scheduled visits and unscheduled walk-ins flow through M2 before reaching clinical care:

1. **Appointment Lifecycle:** Book, view, reschedule (retaining prior date/time history), cancel (with mandatory reason), and mark no-show (after scheduled slot passes).
2. **Schedule & Calendar Management:** Provide day/week/month visual calendars per doctor and Admin-only schedule configuration (working days, hours, slot durations, break periods, appointment types, holiday/closure dates).
3. **Real-Time Digital Queue:** Check in scheduled patients and register walk-ins into a live daily queue with sequential numbering, status progression, privacy-safe display names, and wait-time estimation.
4. **Notification Triggers & Reporting:** Emit domain events for booking, modification, cancellation, 24-hour reminders, queue-called alerts, and encounter-completion wait/duration metrics.

---

## 2. Scope Boundaries

### In Scope (Owned by `appointment-svc`)
- Booking appointments for existing registered patients (`M1`).
- Validating past-date rules, clinic working hours/breaks, closure dates, double-booking conflicts, and same-patient/same-date duplicate checks.
- Rescheduling appointments while retaining prior schedule history (`CMP-APT-003`).
- Cancelling appointments with mandatory reason (retaining history; never hard-deleting) and cancelling queue entries (`CMP-APT-010`).
- Recording manual no-shows after appointment time passes (`CMP-APT-011`).
- Doctor calendars (day/week/month) and time-ordered daily schedules (`CMP-APT-005`).
- Check-in of scheduled patients and walk-in queue entry without prior appointment (`CMP-APT-006`, `CMP-APT-007`).
- Live doctor-specific queue view with auto-refresh and Call Next Patient flow (`CMP-APT-008`, `CMP-APT-009`).
- Schedule configuration (`CMP-APT-013`).
- Publishing domain events for Notification Service (`M10`), Clinical Service (`M3`), and Reporting Service (`M8`).

### Out of Scope (Owned by Other Modules)
| Capability | Owning Module / Service | How M2 Interacts |
|---|---|---|
| Patient registration & identity data | **M1 — Patient Service** | M2 validates `patientId` (internal UUID) and searches patients via REST API; never registers new patients. |
| User authentication, JWT & role management | **Identity Service / API Gateway** | M2 validates JWT claims and checks doctor existence/role via Identity API. |
| Clinical consultation / EMR encounters | **M3 — Clinical Service** | M2 emits `appointment.checked_in` / `appointment.started` (`queue.consultation_started`) and consumes `encounter.finalised`. |
| Billing & payments | **M6 — Billing Service** | Out of scope (Cashier only has read-only calendar view if enabled per `OD-M2-18`). |
| ANC-specific maternity scheduling | **M7 — Maternity Service** | Out of scope (`appointmentType = "ANC"` exists in catalogue, maternity workflow lives in M7). |
| Analytics & reporting dashboards | **M8 — Reporting Service** | M2 emits `appointment.completed` and exposes/retains no-show & queue history. |
| SMS gateway integration & delivery | **M10 — Notification Service** | M2 publishes events only; M10 owns provider credentials, dispatch, retries, and delivery logs. |
| Offline sync engine | **M10 SYN — Sync Service** | M2 conforms to sync rules (`SRS-INT-30..42`); sync transport lives in Sync Service / client SQLite. |

---

## 3. Actors & Role Access Matrix

The consolidated specification (`CC-M2-CONS-v1.1` §2.1) and developer spec (`CC-M2-SPEC-v1.0` §1.4) define the following role permissions. Items with cross-source differences are annotated and tracked in [`06-decisions/open-decisions.md`](../06-decisions/open-decisions.md).

| Action | Nurse | Doctor | Admin | Cashier | Lab Tech | Pharmacy Tech | Notes |
|---|---|---|---|---|---|---|---|
| View appointment calendar / daily schedule | ✓ | ✓ *(own)* | ✓ | ✓ *(view only)* | ✗ | ✗ | Cashier field visibility requires confirmation (`OD-M2-18`). Doctor defaults to own schedule. |
| Book appointment | ✓ | ✗ | ✓ | ✗ | ✗ | ✗ | — |
| Reschedule / Modify appointment | ✓ | ✗ | ✓ | ✗ | ✗ | ✗ | Added in `CC-M2-CONS-v1.1` (`CMP-APT-003`). |
| Cancel appointment | ✓ | ✗ | ✓ | ✗ | ✗ | ✗ | Requires mandatory reason. |
| Mark no-show | ✓ | ✗ | ✓ | ✗ | ✗ | ✗ | Only after appointment time passes (`OD-M2-12`). |
| Check in scheduled patient | ✓ | ✗ | ✓ *(SPEC)* / *TBD (CONS)* | ✗ | ✗ | ✗ | `SPEC` grants Admin; `CONS` notes FRS gives Nurse, SRS silent on Admin (`OD-M2-18`). |
| Add walk-in to queue | ✓ | ✗ | ✓ *(SPEC)* | ✗ | ✗ | ✗ | Patient must exist in M1 first. |
| View active queue | ✓ | ✓ *(own only)* | ✓ *(SPEC)* / *TBD (CONS)* | ✗ | ✗ | ✗ | `BR-APT-10` strictly forbids Doctor from viewing another doctor's queue (`403`). |
| Call next / update queue status | ✓ *(CONS)* / ✗ *(SPEC)* | ✓ *(own queue)* | ✗ | ✗ | ✗ | ✗ | **Conflict (`OD-M2-18`):** `SPEC` restricts Call Next to Doctor only; `CONS` notes Nurse + Doctor can update queue status per FRS/SRS workflow. Confirm with PO. |
| Cancel queue entry | ✓ | ✗ | ✓ *(override TBD)* | ✗ | ✗ | ✗ | `CMP-APT-010` grants Nurse; `SPEC §5.2` notes Admin override for `IN_PROGRESS`. |
| Configure working hours / slots / closures | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | Global clinic config in v1.0; per-doctor config open under `OD-M2-15`. |
