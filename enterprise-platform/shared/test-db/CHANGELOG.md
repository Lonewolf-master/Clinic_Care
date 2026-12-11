# Changelog - @enterprise/test-db
## - 2026-12-08
### Added
- Shared test-database bootstrap for the database-backed service suites: reuses a reachable
  `TEST_DATABASE_URL` (CI provides postgres:16-alpine on 127.0.0.1:5433) and otherwise starts an
  embedded PostgreSQL 16 server for the test run, so `npm test` needs no external database.
  Test-only dependency (`embedded-postgres`); the runtime stack is unchanged.
