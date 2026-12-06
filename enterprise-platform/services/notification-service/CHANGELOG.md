# Changelog - notification-service

All notable changes to **notification-service** will be documented in this file.

## [Unreleased]
### Fixed
- Added a standalone `package-lock.json` so Docker builds install the same dependency versions every time; the Dockerfile now installs with `npm ci --omit=dev` instead of the deprecated `npm install --production`. No API, schema or runtime configuration change.
- Converted `package.json`, `app.js`, `server.js`, `routes/`, `controllers/`, and `services/` to ESM and wired existing `middleware/correlation.js`, `middleware/error-handler.js`, and `utils/async-handler.js` to resolve startup `MODULE_NOT_FOUND` errors.
- Fixed OpenAPI YAML syntax: quoted `exampleMessage` strings containing `{{...}}` to prevent YAML parsing errors (line 440).
### Added
- Added `src/config/swagger.js`, `src/docs/notification.docs.yaml`, `/docs/openapi.json` alias, and unit tests in `tests/notification.test.js`.
- Added Swagger UI at `GET /docs` with `bearerAuth` Authorize flow and Try it out, gated by `API_DOCS_ENABLED` (AGENTS.md §7.3).
- Added complete OpenAPI 3.0.3 specification at `openapi/openapi.yaml` with all endpoints: `/health`, `/health/ready`, `/api/v1/notifications` (GET/POST), `/api/v1/notifications/{notificationId}` (GET/DELETE), `/api/v1/notifications/{notificationId}/retry` (POST), `/api/v1/notifications/templates` (GET), `/api/v1/notifications/stats` (GET).
- Added `swagger-ui-express` and `yaml` dependencies.
- Registered notification-service in API Gateway `services.json` with correct `openApiPath: /docs/openapi.json` and `openApiFile`.

## - 2026-12-04
### Added
- Initialized notification-service using standard Express MVC + OpenAPI architecture.
- Added health check and sample notification CRUD endpoints.
- Exposed raw OpenAPI specification at `GET /api-docs.json`.
