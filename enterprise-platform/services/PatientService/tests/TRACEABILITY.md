# Requirement traceability

| Requirement | Test coverage |
|---|---|
| CMP-PAT-001, 002, 005, 006, 008, 010, 011, 013, 017 | `tests/api/patients.api.test.js` (API behavior and envelope; partial workflow coverage) |
| CMP-PAT-003, 004, 014 | `tests/unit/domain.test.js` (required input, phone, and system-field validation) |
| CMP-PAT-007, 018 | `tests/unit/services.test.js` verifies stale `USE_EXISTING` decisions return 409 without a patient insert or registration event; candidate matching is implemented in `src/domain/duplicate-detector.js` |
| CMP-PAT-009, 020 | lifecycle implementation in `src/domain/patient.js`; focused API coverage partial |
| CMP-PAT-012 | offline service implementation; dedicated batch tests not yet included |
| CMP-PAT-015 | JPEG validation implemented; endpoint test not yet included |
| CMP-PAT-016 | synthetic seed utility included; PostgreSQL benchmark not run |
| CMP-PAT-019 | history service and role policy included; dedicated pagination test not yet included |
| BR-PAT-01, BR-PAT-02 | `tests/unit/domain.test.js` clinic ID and Luhn cases |
| BR-PAT-03 | duplicate detector implementation; see service and domain layer |
| BR-PAT-04 | `DELETE` is refused by staff controller; endpoint test not yet included |
| BR-PAT-05, BR-PAT-06 | Not specified in the supplied requirement list. |
| PO-DEC-01, PO-DEC-02, PO-DEC-03 | Mandatory phone and separate identifiers/contact groups implemented; `tests/unit/domain.test.js` |
| Barcode image rendering/printing and offline client storage | NOT COVERED: explicitly out of scope. |

