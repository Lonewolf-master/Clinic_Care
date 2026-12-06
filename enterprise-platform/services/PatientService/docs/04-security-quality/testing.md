# Testing

## Test commands

Run commands from the PatientService directory:

| Command | Scope |
|---|---|
| `npm test` | Unit, API, view, and security suites; deterministic in-memory adapters. |
| `npm run test:unit` | Domain, service, model-port, token, and utility tests. |
| `npm run test:api` | JSON API and workflow tests. |
| `npm run test:views` | Server-rendered page behavior. |
| `npm run test:security` | Authorization and authentication realm boundaries. |
| `npm run test:integration` | PostgreSQL integration tests. |
| `npm run test:perf` | Search performance test with synthetic data. |
| `npm run test:coverage` | Main deterministic suites with V8 coverage. |

## Test design and safety

- Default test suites use in-memory models and do not require PostgreSQL.
- The service regression test empties the fresh duplicate lookup after a candidate was selected and verifies that `USE_EXISTING` returns HTTP 409 without inserting a patient or `patient.registered` outbox event. Gateway coverage verifies the staff route rewrite and unchanged patient-auth/portal prefixes.
- Integration tests require an operator-provided dedicated database whose name ends in `_test`; verify the target before running. Never use a production database.
- Performance data is synthetic and can be created with `npm run seed:perf`. Do not treat local test timing as a production service-level guarantee.
- Vitest coverage thresholds are 85% lines/functions/statements and 80% branches for included source.

## Coverage references

`tests/TRACEABILITY.md` maps consolidated requirement IDs to test files and records known coverage gaps. Important suites include:

- `tests/api/patients.api.test.js`, `tests/api/portal-and-photo.api.test.js`
- `tests/unit/domain.test.js`, `tests/unit/portal.test.js`, `tests/unit/history-and-outbox.test.js`
- `tests/security/authorization-boundaries.security.test.js`, `tests/security/realms.security.test.js`
- `tests/integration/database.int.test.js`, `tests/performance/search-50k.perf.test.js`

Some documented requirements have implementation but incomplete focused test coverage; use the traceability table rather than inferring that every acceptance scenario is tested.
