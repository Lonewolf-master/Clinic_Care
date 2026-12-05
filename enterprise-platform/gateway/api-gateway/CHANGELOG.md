# Changelog - api-gateway

## [Unreleased]
### Added
- Added a 10-per-15-minute login and MFA verification throttle keyed by the resolved client IP. The Gateway trusts private proxy hops and overwrites forwarded-IP headers before proxying.

- Added `src/config/openapi.aggregator.js` and `GET /docs/all.json` to merge all microservice OpenAPI contracts into the gateway Swagger UI grouped by ClinicCare module (`M2`–`M9`) with namespaced component `$ref`s.
- Added `src/config/gateway.openapi.json` and `src/config/services.json` so Swagger UI at `/api-docs` loads immediately and dynamically lists registered microservices.
- Added unit tests covering `GET /health`, `GET /docs/gateway.json`, `GET /api-docs/`, `x-correlation-id` propagation, proxy routing, and 503/404 handling.
### Fixed
- Fixed Express mount-path stripping in `http-proxy-middleware` routes so `/docs/<service>.json` proxies to `/api-docs.json` and `/api/v1/<resource>` preserves the full path.
### Changed
- Hardened `Dockerfile` with multi-stage Node 22 Alpine build, non-root user (`appuser`), and `/health` `HEALTHCHECK`.

## - 2026-12-04
### Added
- Express API Gateway with correlation ID injection and unified Swagger UI at /api-docs.
