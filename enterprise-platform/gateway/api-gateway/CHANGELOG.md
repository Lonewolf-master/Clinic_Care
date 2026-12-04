# Changelog - api-gateway

## [Unreleased]
### Added
- Added unit tests covering `GET /health`, `x-correlation-id` propagation, and 404 handling.
### Changed
- Hardened `Dockerfile` with multi-stage Node 22 Alpine build, non-root user (`appuser`), and `/health` `HEALTHCHECK`.

## - 2026-12-04
### Added
- Express API Gateway with correlation ID injection and unified Swagger UI at /api-docs.
