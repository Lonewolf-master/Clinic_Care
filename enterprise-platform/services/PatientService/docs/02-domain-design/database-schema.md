# Database schema

Numbered SQL migrations in `migrations/` create and evolve the PostgreSQL schema. Names below reflect the current migrations.

## `patient_svc`

| Table | Purpose | Important constraints/indexes |
|---|---|---|
| `patients` | Patient demographic, contact, lifecycle, provenance, and photo-reference record. | UUID primary key; unique `clinic_id`; DOB not future; enum-like CHECKs; non-ACTIVE requires reason. GIN trigram index on normalized name; indexes on phone, name+DOB, and DOB. |
| `clinic_id_counters` | Allocates yearly ClinicCare ID sequence. | Year primary key; counter constrained to 1–999,999. |
| `patient_audit_history` | Before/after patient field values and change type. | Patient foreign key; append-only triggers reject UPDATE/DELETE/TRUNCATE. |
| `access_audit_log` | Access/action outcomes and request context. | Append-only triggers reject UPDATE/DELETE/TRUNCATE. |
| `outbox_events` | Transactional event delivery queue. | Status constrained to PENDING/PUBLISHED/DEAD; index on status and creation time. |
| `offline_registrations` | Idempotency mapping and previous sync result. | Provisional patient ID primary key; idempotency key unique. |

## `patient_auth_svc`

| Table | Purpose | Important constraints/indexes |
|---|---|---|
| `patient_portal_accounts` | Portal account linked by patient UUID. | Unique patient, clinic ID, and phone; password hash and verification/lock counters. |
| `patient_refresh_tokens` | Hashed refresh-token lifecycle. | Unique token hash; account foreign key; account lookup index. |
| `patient_otp_codes` | HMAC-protected phone-verification/password-reset codes. | Purpose CHECK; account foreign key; expiry, attempts, and consumed timestamp. |

## Operational notes

- `001_init_schema.sql` enables `pg_trgm`, creates the legacy schemas, patient table, and search indexes.
- `002_audit_and_outbox.sql` adds audit tables/triggers and outbox.
- `003_offline_registrations.sql` adds offline sync persistence.
- `004_patient_portal_auth.sql` adds portal accounts, refresh tokens, and OTPs.
- `005_rename_service_schemas.sql` renames the legacy schemas to `patient_svc` and `patient_auth_svc`.
- The migration runner records applied filenames in `public.schema_migrations` and applies each migration transactionally.
- The migration set does not establish production role grants or external audit forwarding.
