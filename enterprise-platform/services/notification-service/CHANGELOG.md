# Changelog - notification-service

All notable changes to **notification-service** will be documented in this file.

## [Unreleased]
### Fixed
- Converted `package.json`, `app.js`, `server.js`, `routes/`, `controllers/`, and `services/` to ESM and wired existing `middleware/correlation.js`, `middleware/error-handler.js`, and `utils/async-handler.js` to resolve startup `MODULE_NOT_FOUND` errors.
### Added
- Added `src/config/swagger.js`, `src/docs/notification.docs.yaml`, `/docs/openapi.json` alias, and unit tests in `tests/notification.test.js`.

## - 2026-12-04
### Added
- Initialized notification-service using standard Express MVC + OpenAPI architecture.
- Added health check and sample notification CRUD endpoints.
- Exposed raw OpenAPI specification at `GET /api-docs.json`.
