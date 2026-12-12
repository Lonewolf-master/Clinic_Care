# Changelog - api-gateway

## [Unreleased]
### Fixed
- Bundled AppointmentService's OpenAPI YAML in the Gateway image as a fallback. The Gateway now registers it only when `APPOINTMENT_SERVICE_URL` is configured, so the Gateway-only root Compose shell does not advertise or proxy to a container-local default; configured deployments still publish the contract when service docs are unavailable. Contract publication indicates configuration, not upstream readiness; requests to an unavailable configured target still return 503. Unified operations inherit service-level OpenAPI security unless they define their own. Added a built-image regression script and CI step verifying omitted operations without a target, and all five appointment/queue operations plus bearer security with a configured but unreachable docs target. The walk-in workflow remains “Needs confirmation” under OD-M2-05; it was not promoted to approved. Validation: Gateway unit suite 17/17; image regression passed both cases; root and platform Compose configs passed; local Gateway was rebuilt and the five operations/security were verified directly and through the frontend proxy. No API or authorization enforcement behavior changed.
- Added unauthenticated `/health/live` and `/health/ready` probes while preserving `/health`; Gateway readiness is process-only and does not report upstream service health. Updated the standalone and unified OpenAPI documents. Validation: Gateway unit suite 18/18 and platform contract suite passed.
- Reconciled Gateway exposure with implemented service routes: PatientService OpenAPI now uses the `/api/v1` gateway server base so patient-auth and patient-portal operations appear in `/docs/all.json`; Identity security and backup prefixes are proxied; unimplemented Notification operations marked `x-implementation-status: proposed` remain in the service spec but are omitted from the unified gateway contract. Path-prefix normalization now respects segment boundaries.
- Added path-by-path contract coverage for every configured public prefix, all 135 implemented Express route operations, their OpenAPI operations, gateway rewrites, and direct-only health/docs/internal exclusions. Gateway health tag metadata now consistently declares `API Gateway`; the standalone contract retains the local `http://localhost:8000` server and the unified spec uses a same-origin `/` server. Validation: contract/health tests passed; Gateway unit tests 17/17; Notification tests 22/22; ESLint and `git diff --check` passed.
### Added
- Registered maternity-service (M10 — Maternity & ANC): `/api/v1/maternity/*` is proxied unchanged to `MATERNITY_SVC_URL` (compose: `http://maternity-service:8008`) with the caller's bearer token, and its contract appears in `/docs/all.json`. The image bundles the maternity OpenAPI file as the offline fallback. Access is still decided by maternity-service (identity-signed `VIEW_PREGNANCY`, `ENROL_PREGNANCY`, `RECORD_ANC_VISIT`, `RECORD_LABOUR`).
  - Routed and published only when `MATERNITY_SVC_URL` is set (`requireTargetEnv`), so a stack that does not deploy maternity-service (`docker-compose.prod.yml`) neither lists its operations nor proxies to a default address.
  - Staff bearer tokens are forwarded to it only over https or to loopback (`requireHttps`); plain http needs `MATERNITY_SVC_ALLOW_HTTP=true`, set by docker-compose for the isolated `enterprise-net`. Otherwise the service is left unrouted and a warning is logged.
  - After 20 responses of 401 from `/api/v1/maternity` to one client IP within 15 minutes, the Gateway answers 429 with `Retry-After` without forwarding. Maternity-service durably audits every rejected credential, so unthrottled anonymous requests would each cost a database write. Requests with valid tokens are not counted.
- Added a 10-per-15-minute login and MFA verification throttle keyed by the resolved client IP. The Gateway trusts private proxy hops and overwrites forwarded-IP headers before proxying.
### Fixed
- `.env.example` now lists every service URL in `src/config/services.json`, not just six of them. PatientService, laboratory-service, clinical-service and maternity-service were missing, so a Gateway started from the example file silently left those modules out of routing and out of `/api-docs`. Maternity needs `MATERNITY_SVC_URL` because it is `requireTargetEnv`; without it the module is not routed at all, which is the intended behaviour for a stack that does not deploy it.
- The `requireHttps` warning named the service URL variable and called it "not https", which read as though the URL were malformed. It now names the offending origin and says how to fix it.
- Corrected the local PatientService target to port 8002; port 3003 belongs to Clinical Service and caused its OpenAPI document to shadow PatientService in the unified gateway contract.

- Added `src/config/openapi.aggregator.js` and `GET /docs/all.json` to merge all microservice OpenAPI contracts into the gateway Swagger UI grouped by ClinicCare module (`M2`–`M9`) with namespaced component `$ref`s.
- Added `src/config/gateway.openapi.json` and `src/config/services.json` so Swagger UI at `/api-docs` loads immediately and dynamically lists registered microservices.
- Added unit tests covering `GET /health`, `GET /docs/gateway.json`, `GET /api-docs/`, `x-correlation-id` propagation, proxy routing, and 503/404 handling.
### Fixed
- Fixed Express mount-path stripping in `http-proxy-middleware` routes so `/docs/<service>.json` proxies to `/api-docs.json` and `/api/v1/<resource>` preserves the full path.
- Rewrote Gateway staff API requests, including `POST /api/v1/PatientServices` (`createPatient`) and `GET /api/v1/PatientServices` (`searchPatients`), to the mounted `/api/v1/patients` route. Request/response contracts are unchanged; patient-auth and patient-portal prefixes remain untouched.
- Bundled the PatientService OpenAPI fallback in the Gateway image so its staff search and registration operations remain in the unified contract when the service docs endpoint is unavailable.
### Changed
- Hardened `Dockerfile` with multi-stage Node 22 Alpine build, non-root user (`appuser`), and `/health` `HEALTHCHECK`.

## - 2026-12-04
### Added
- Express API Gateway with correlation ID injection and unified Swagger UI at /api-docs.
