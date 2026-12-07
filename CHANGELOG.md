# ClinicCare Changelog

## [Unreleased]

### Added
- Added workspace-wide `AGENTS.md` instructions for live todo tracking, contradiction and clarity gates, documentation synchronization, changelog requirements, validation rules and completion summaries for AI coding assistants.

### Fixed
- Production Compose/CI coverage was expanded to the local application service set and shared secret names were normalized. Deployment is not yet ready: Billing's migration approval, Reporting's database ownership, and provisioning of existing EC2 PostgreSQL volumes conflict with current service documentation. See `docs/open-decisions.md`; no production deployment was performed.
- Merged `main` into `Wisdom`, reconciled deployment, service configuration and frontend conflicts, corrected the identity-service changelog, and pointed the gateway's local PatientService target to port 8002 rather than Clinical Service's port 3003. Backend and frontend tests pass.
- Applied CodeRabbit review fixes across specifications, Identity recovery, Admin workspace, PostgreSQL 16 compatibility, TLS validation, and Brevo/Patient utility configuration.
