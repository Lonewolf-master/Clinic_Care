# Changelog - notification-service

All notable changes to **notification-service** will be documented in this file.

## [Unreleased]
### Changed
- Added explicit `/health/live` and `/health/ready` routes while retaining `/health`. Runtime OpenAPI now loads the canonical contract instead of the stale Swagger fragment; corrected provider, event, and readiness descriptions to match in-memory event recording with delivery disabled. Validation: Notification suite 22/22, OpenAPI YAML parsing, and platform contract suite passed.
- Notification Service now accepts the supported Appointment trigger event names but explicitly records `deliveryStatus: DISABLED` / `PROVIDER_NOT_CONFIGURED`; receiving an event does not dispatch SMS or email. Provider, template/content, consent, retry, and retention decisions remain open. Updated OpenAPI and operational decision docs. Validation: Notification suite 22/22.
- Operations not implemented by Notification Service now carry `x-implementation-status: proposed`; the Gateway preserves these in the service specification but excludes them from `/docs/all.json`. The implemented ADMIN list operation remains exposed.

### Configuration
- Removed unused SMS gateway and recipient-encryption settings: Notification Service had no dispatch worker consuming them. SMS delivery remains unimplemented pending an approved provider and delivery contract.

### Documentation
- Updated SMS content guidance to require approved templates before dispatch, preserved provider-secret redaction, recorded OD-NOT-02 for the 24-hour versus missed-visit reminder conflict, and clarified that email delivery is in scope with provider/content/consent approvals unresolved.

### Removed
- BREAKING CHANGE: removed `POST /api/v1/notifications` (`createNotification`). Notifications are no longer created by hand by anyone, ADMIN included; they are created only from events (see `POST /internal/events` below). The `CreateNotificationInput` schema, `IdempotencyKey` parameter and `IdempotentReplay` / `RecipientNotFound` responses were removed from `openapi/openapi.yaml` with it. Migration: callers must stop calling it (it now returns 404); a service that needs a notification sends its domain event instead. FR-NOT-01..04 and FR-NOT-06 are now met through events only.
### Security
- BREAKING CHANGE: `GET /api/v1/notifications` (`listNotifications`) now requires an identity-service access token with the `ADMIN` role; it is the ADMIN monitoring view. Before this it answered anyone without a token, through the gateway included. Tokens are verified (RS256) against identity's JWKS. Missing or invalid tokens, tokens from another issuer, and password-change tokens (no roles) get 401 `ERR_UNAUTHENTICATED`; `NURSE`, `DOCTOR`, `PHARMACY`, `CASHIER`, `LABORATORY` and other roles get 403 `ERR_FORBIDDEN`. `/health` and the OpenAPI spec stay public. A per-user "my notifications" view is planned separately. Migration: send `Authorization: Bearer <token>` as an ADMIN.
- Configuration: the service now reads `JWKS_URL` and `JWT_ISSUER` (the names docker-compose already passes) and refuses to start without them. `JWT_AUDIENCE` is optional and checked only when set, because identity tokens carry no `aud`. `JWT_ROLE_CLAIM` defaults to `roles`. Added the `jose` dependency.
### Added
- `POST /internal/events` (`receiveEvent`, FR-NOT-02): service-to-service intake for `lab.result.validated.v1` (laboratory-svc), `pharmacy.drug.dispensed.v1` and `pharmacy.stock.low.v1` (pharmacy-svc), in the envelope their outbox dispatchers already send to `{NOTIFICATION_SVC_URL}/internal/events`. Requires `X-Internal-Token` equal to `INTERNAL_SERVICE_TOKEN` (constant-time compare; with no token configured every call gets 401). Not routed by the gateway. Each event is recorded once per `eventId` as a notification with status `RECEIVED` (202; a repeat returns 200 with `duplicate: true`); unsupported event types and malformed envelopes get 422 `ERR_VALIDATION`. The event's `data` is not stored. Recipients, templates and SMS/email delivery are not implemented, and records are kept in memory and lost on restart until the `notification_svc` schema is wired.
- Operator note: lab and pharmacy only send these events when their `NOTIFICATION_SVC_URL` is set; docker-compose leaves it empty for both, so no events arrive until it is set to `http://notification-service:3008`.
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
