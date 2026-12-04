# Database Migrations Strategy — `appointment_svc`

## 1. Isolation Rules

- All migration scripts live inside `services/appointment-service/migrations/` (applied by the service's built-in SQL migrator, `src/db/migrate.js`).
- Every migration explicitly qualifies objects with `appointment_svc.` (or sets `search_path = appointment_svc`) and **never** touches `public` or any other microservice's schema.
- The shared PostgreSQL container's bootstrap script (or first migration) creates:
  1. Schema `appointment_svc`
  2. Dedicated least-privilege role `appointment_user` with privileges limited to `appointment_svc`

---

## 2. Ordered Migration Plan

1. **`V001__create_schema_and_enums.sql`**
   - `CREATE SCHEMA IF NOT EXISTS appointment_svc;`
   - Create `appointment_status`, `queue_entry_type`, `queue_status` enums.
2. **`V002__create_appointments_and_history.sql`**
   - Create `appointment_svc.appointments`, `uq_appointments_doctor_slot_active`, lookup indexes, and `appointment_svc.appointment_history`.
3. **`V003__create_queue_entries.sql`**
   - Create `appointment_svc.queue_entries`, `uq_queue_daily_number_per_doctor`, `uq_queue_one_active_consult_per_doctor`, and active queue index.
4. **`V004__create_schedule_configs_and_seed.sql`**
   - Create `appointment_svc.schedule_configs` with `singleton_guard` and insert default clinic schedule if table is empty.
5. **`V005__create_audit_and_outbox_tables.sql`**
   - Create `appointment_svc.audit_logs`, `appointment_svc.processed_events`, and `appointment_svc.outbox_events`.

---

## 3. Rollback & Safety Rules

- Migrations run automatically at `appointment-svc` startup (or via dedicated `migrate` init container in `docker-compose.yml`) before serving HTTP traffic.
- Never alter `slot_duration_min` migration logic in a way that mutates existing `appointments` rows (`FR-APT-07`).
- Never drop `appointments`, `queue_entries`, or `audit_logs` in production upgrades (`CONS BR-APT-05`).
