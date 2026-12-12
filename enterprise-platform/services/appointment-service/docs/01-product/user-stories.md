# User Stories — Module M2 (`US-APT-01` – `US-APT-13`)

Derived from `CC-M2-CONS-v1.1` §7, mapped to unified requirements (`CMP-APT-*`) and product backlog items (`PB-APT-*`).

| Story ID | User Story | Requirement Trace | Backlog | Priority |
|---|---|---|---|---|
| **US-APT-01** | As a **Nurse** (or Admin), I want to book an appointment for an existing patient with a date, time slot, appointment type, and assigned doctor, so that the visit is scheduled. | `CMP-APT-001` | `PB-APT-001` | Must |
| **US-APT-02** | As a **Nurse/Admin**, I want date and appointment conflict validation, so that past-date bookings, closure bookings, and double-bookings are prevented and same-patient duplicates are surfaced. | `CMP-APT-002` | `PB-APT-002` | Must |
| **US-APT-03** | As a **Nurse/Admin**, I want to reschedule an appointment while preserving the previous date/time, so that schedule changes remain traceable. | `CMP-APT-003` | `PB-APT-004` | Should |
| **US-APT-04** | As a **Nurse/Admin**, I want to cancel an appointment with a mandatory reason, so that the patient, clinic records, and active queue accurately reflect the cancellation. | `CMP-APT-004` | `PB-APT-005` | Must |
| **US-APT-05** | As a **Doctor/Nurse**, or as a **Cashier** viewing operational fields only, I want to view appointment calendars by day, week, and month, so that I can plan and manage patient flow without exposing patient details to Cashier. | `CMP-APT-005` | `PB-APT-003`; approved `OD-M2-18` | Must |
| **US-APT-06** | As a **Nurse**, I want to check in a scheduled patient and issue a sequential daily queue number, so that the patient joins the doctor's waiting line. | `CMP-APT-006` | `PB-APT-006`, `PB-APT-008` | Must |
| **US-APT-07** | As a **Nurse**, I want to add an existing walk-in patient to the queue without a prior appointment, so that unscheduled patients can be served and distinguished from scheduled visits. | `CMP-APT-007` | `PB-APT-007` | Must |
| **US-APT-08** | As a **Nurse/Doctor**, I want to see a live doctor-specific waiting queue with position/number, privacy-truncated patient name, entry type, arrival time, and wait estimate that updates automatically, so that I can manage waiting patients without manual reloads. | `CMP-APT-008` | `PB-APT-009` | Must |
| **US-APT-09** | As a **Doctor**, I want to call the next patient and advance queue status forward-only, so that consultation handoff to Clinical (`M3`) is controlled and orderly. | `CMP-APT-009` | `PB-APT-010`; approved `OD-M2-18` | Must |
| **US-APT-10** | As a **Nurse**, I want to cancel a queue entry while retaining it in daily history, so that the active queue stays accurate without losing audit history. | `CMP-APT-010` | `PB-APT-010` | Should |
| **US-APT-11** | As a **Nurse/Admin**, I want to mark a patient as no-show after their scheduled appointment time passes, so that attendance metrics and audit logs are accurate. | `CMP-APT-011` | `PB-APT-011` | Must |
| **US-APT-12** | As a **patient with a valid phone number**, I want booking/change/cancellation SMS, 24-hour reminders, and queue-called notices (without clinical details), so that I know when to attend. | `CMP-APT-012` | `PB-APT-013`, `PB-APT-014` | Should |
| **US-APT-13** | As an **Admin**, I want to configure clinic working days, hours, breaks, slot durations, appointment types, and holiday/closure dates, so that booking validation enforces clinic policy. | `CMP-APT-013` | `PB-APT-012` | Must |
