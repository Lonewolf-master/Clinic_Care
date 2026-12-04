# Changelog

## 2026-12-04

### Added

- Added a bilingual ClinicCare hub with selectable workspaces for the Gateway-registered modules.
- Added contract-driven module screens with operation search/filtering, request parameter and body editors, response display, and write-request confirmation.
- Added a roadmap for services that are not exposed in the unified Gateway contract.
- Added same-tab access-token handling and support for binary patient photo uploads.

### Fixed

- Pointed the HTML entry page at the TypeScript React application.
- Proxied unified OpenAPI documentation requests through the frontend Nginx gateway.
- Corrected the API origin configuration and aligned it across the client and Docker build.
- Aligned Vite with the installed Vitest peer requirements and restored a reproducible clean install.
