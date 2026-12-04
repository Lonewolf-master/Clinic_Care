# Database Migrations — Clinical/EMR Service (M3)

> Source: SRS §8.4 (Data Design), SRS-CON-01

The DDL for all migrations is fully specified in `02-domain-design/database-schema.md`. This document covers migration execution procedures only.

---

## Migration Inventory

| Migration | File | Description |
|---|---|---|
| V003.001 | `V003.001__create_encounter.sql` | `encounter` table + immutability trigger |
| V003.002 | `V003.002__create_vital_signs.sql` | `vital_signs` table with generated BMI column |
| V003.003 | `V003.003__create_diagnosis.sql` | `diagnosis` table + partial unique index (one primary) |
| V003.004 | `V003.004__create_prescription.sql` | `prescription` table with JSONB items |
| V003.005 | `V003.005__create_lab_request.sql` | `lab_request` table |
| V003.006 | `V003.006__create_referral.sql` | `referral` table |
| V003.007 | `V003.007__grant_permissions.sql` | GRANT statements for `clinical_app` role |

---

## Running Migrations

### Pre-deployment Checklist

- [ ] Back up `clinical_db` before any migration run
- [ ] Confirm database user has `DDL` privileges
- [ ] Verify no active encounters are in `OPEN` status (for schema changes)
- [ ] Confirm Flyway version ≥ 9.x installed

### Apply All Pending Migrations

```bash
flyway -url=jdbc:postgresql://${DB_HOST}:${DB_PORT}/${DB_NAME} \
       -user=${DB_USER} \
       -password=${DB_PASSWORD} \
       -locations=filesystem:./db/migrations \
       migrate
```

### Check Migration Status

```bash
flyway -url=jdbc:postgresql://${DB_HOST}:${DB_PORT}/${DB_NAME} \
       -user=${DB_USER} \
       -password=${DB_PASSWORD} \
       info
```

### Validate Applied Checksums

```bash
flyway -url=jdbc:postgresql://${DB_HOST}:${DB_PORT}/${DB_NAME} \
       -user=${DB_USER} \
       -password=${DB_PASSWORD} \
       validate
```

---

## Rollback Policy

Flyway Community Edition does not support automatic rollback.

**Rollback procedure:**

1. Restore from pre-migration backup (preferred for data-loss-safe rollback).
2. Alternatively, write a manual undo script (`U003.00X__undo_<description>.sql`) and apply with `flyway undo` (Flyway Teams required).

**When to rollback:**
- Migration fails mid-run and leaves the schema in a partial state
- Post-migration smoke tests fail (see Runbook)
- Application fails to start after migration

---

## Migration Naming Convention

```
V{major}.{minor}.{patch}__{description}.sql
```

- Major `003` = M3 Clinical/EMR Service
- Minor/patch = sequential within the module
- Description: snake_case, verb-first (`create_`, `add_`, `drop_`, `alter_`)

---

## Notes

- All migration files are **immutable** once applied to any environment. Never edit a committed migration; create a new one instead.
- The `flyway_schema_history` table in `clinical_db` tracks all applied migrations.
- Migrations run as part of the CI/CD deploy pipeline before the application process starts.
