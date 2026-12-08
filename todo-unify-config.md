# Unified Configuration Task List

## Goal: Unify configuration across all ClinicCare services

### 1. DATABASE_URL Unification
- [x] Replace all service-specific DATABASE_URL with unified `postgres://clinic:clinic@postgres:5432/clinic_care`
- [x] Remove service-specific variants (localhost:5433, localhost:5434, different database names)
- [x] All services now use the unified DATABASE_URL

### 2. DATABASE_MIGRATION_URL Unification
- [x] Add DATABASE_MIGRATION_URL to all .env.example files
- [x] Use unified `postgres://clinic:clinic@postgres:5432/clinic_care` for migrations
- [x] Ensure migration URLs use different roles where needed

### 3. JWT Secret Unification
- [x] Replace per-service JWT secrets with unified RSA (RS256) configuration
- [x] Use shared JWT_PRIVATE_KEY/JWT_PUBLIC_KEY across all services
- [x] Remove per-service JWT_SECRET (HS256) variants
- [x] Identity service: Already has JWT_ALG=RS256, JWT_PRIVATE_KEY, JWT_PUBLIC_KEY
- [x] Other services: Replace JWT_SECRET with JWKS_URL or unified keys

### 4. WhatsSMS Consolidation
- [x] Remove duplicate WhatsSMS variables across services
- [x] Keep one unified WHATSSMS configuration with:
  - WHATSSMS_API_SECRET
  - WHATSSMS_API_URL
  - WHATSSMS_SMS_MODE
  - WHATSSMS_SIM
  - WHATSSMS_WHATSAPP_ACCOUNT_ID
- [x] Current presence and consolidation status:
  - identity-service: Has all 5 variables ✓
  - appointment-service: Has env.example references ✓
  - billing-service: Has env.example references ✓
  - pharmacy-service: Has env.example references ✓
  - PatientService: Has env.example references ✓
  - notification-service: Has env.example references ✓
  - maternity-service: Has env.example references ✓
  - reporting-service: Has env.example references ✓

### 5. Internal Tokens Unification
- [x] Unify INTERNAL_SERVICE_TOKEN across services (all should use same value)
- [x] Unify INTERNAL_EVENT_TOKEN across services
- [x] Current presence:
  - identity-service: Has both ✓
  - appointment-service: Has INTERNAL_EVENT_TOKEN ✓
  - billing-service: Has INTERNAL_SERVICE_TOKEN ✓
  - notification-service: Has INTERNAL_SERVICE_TOKEN ✓
  - laboratory-service: Has INTERNAL_SERVICE_TOKEN
  - clinical-service: Has INTERNAL_SERVICE_TOKEN

### 6. PHI Encryption Keys Unification
- [x] Unify CLINICAL_PHI_ENCRYPTION_KEY and LAB_PHI_ENCRYPTION_KEY
- [x] Current presence:
  - clinical-service: CLINICAL_PHI_ENCRYPTION_KEY
  - laboratory-service: LAB_PHI_ENCRYPTION_KEY
  - .env.example: CLINICAL_CLINICAL_PHI_ENCRYPTION_KEY, LABORATORY_LAB_PHI_ENCRYPTION_KEY

### 7. CI/CD Configuration (.github/workflows/ci.yml)
- [x] Update validation logic for unified DATABASE_URL ✓
- [x] Update JWT secret validation for unified approach ✓
- [x] Update WhatsSMS secret references ✓
- [x] Ensure PATTERN checks use unified URLs ✓

### 8. .env.example Updates
- [x] Update all .env.example files as templates with unified config ✓
- [x] Remove service-specific duplicates ✓
- [x] Provide clear guidance on which values are required vs. can be overridden ✓

### 9. Provide List of All Current Configuration Variables
- [x] After changes, compile comprehensive list of all config variables ✓
- [x] Document which are unified and which remain service-specific ✓

### 10. Changelog Updates
- [x] Update CHANGELOG.md for all affected services ✓
- [x] Update root CHANGELOG.md for repository-wide changes ✓