# Constraints — Laboratory Management (M4)

> Source: ClinicCare_SRS_v1.0 §2.3 (Constraints and Assumptions) and §12 (Deployment).

## Deployment Constraints

| ID | Constraint |
|----|-----------|
| SRS-CON-01 | The system SHALL be deployed entirely on-premises on the clinic's local server. No cloud hosting for clinical data. |
| SRS-CON-02 | A dedicated server machine will be procured and made available. |
| SRS-CON-03 | Android tablets will run Android 10 or higher. |
| SRS-DEP-03 | Node.js runtime version ≥ 18 LTS SHALL be installed on the server. |
| SRS-DEP-04 | Deployment SHALL use a container orchestration approach (e.g., Docker Compose) [PROPOSED — SDD decision]. |

## Network Constraints

| ID | Constraint |
|----|-----------|
| SRS-CON-01 | A stable local WiFi network is assumed throughout the facility. |
| — | No internet dependency for core clinical operations. |
| — | MTN Mobile Money / SMS require internet (affects Billing, not Lab). |

## Integration Constraints

| ID | Constraint |
|----|-----------|
| SRS-INT-23 | Laboratory Service SHALL NOT access any other service's database directly. All cross-service data access is via API calls or events. |
| SRS-INT-25 | Each domain event SHALL have a versioned schema (e.g., `lab.request.created.v1`). |
| SRS-INT-27 | The event bus SHALL provide at-least-once delivery guarantees. |
| SRS-INT-28 | Every event consumer SHALL be idempotent. |
| SRS-INT-29 | Events failing after retry limit → dead-letter store; Admin alerted. |

## Verification Constraints

| ID | Constraint |
|----|-----------|
| SRS-VER-01 | Unit test line coverage SHALL be ≥ 80% for Laboratory Service. |
| SRS-VER-02 | Each functional requirement SHALL have at least one corresponding acceptance test. |

## Performance Constraints

| ID | Constraint |
|----|-----------|
| NFR-PERF-01 | API responses for standard queries SHALL return within 2 s under ≤ 20 concurrent users. |
| NFR-REL-01 | Server availability target: 99.5% during clinic operating hours (07:00–21:00 Mon–Sat) [PROPOSED]. |

## Offline / Sync Constraints

| ID | Constraint |
|----|-----------|
| SRS-INT-31 | The local Android database SHALL cache a configurable number of records for offline access. |
| — | Lab request creation and result entry support full offline mode. |
| — | Printable report generation requires server connectivity (not supported offline). |
| — | Test catalogue is cached on Android; updates require connectivity. |

## Security Constraints

| ID | Constraint |
|----|-----------|
| NFR-SEC-01 | All sessions SHALL be authenticated with JWT (RS256 or HS256 ≥ 256-bit). |
| SRS-SEC-01 | Access tokens expire after 15 min; refresh tokens expire after 8 h or on logout. |
| SRS-SEC-05 | All client-to-server communications SHALL use HTTPS (TLS 1.2+). |
| SRS-SEC-06 | PHI fields in the database SHALL be encrypted at rest using AES-256. |
| SRS-SEC-07 | Local Android database SHALL be encrypted using SQLCipher. |
| SRS-SEC-15 | Development must consider Cameroon Law No. 2010/012 on Cybersecurity. Full legal compliance verification before launch [TBD]. |

## Assumptions

| # | Assumption |
|---|-----------|
| 1 | ASTM/HL7 laboratory instrument interface is **out of scope** (SRS-CON-01 scope boundary — listed as excluded integration). |
| 2 | Test catalogue will be pre-populated by Admin before go-live. |
| 3 | Reference range configuration per sex/age is an Admin setup step and will be done during system commissioning. |
| 4 | The event bus implementation (in-process emitter, Redis pub/sub, Kafka, RabbitMQ) is an SDD decision; this module uses whatever bus is selected. |
