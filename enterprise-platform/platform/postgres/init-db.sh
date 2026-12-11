#!/usr/bin/env bash
set -euo pipefail

runtime_password="${DATABASE_RUNTIME_PASSWORD:?Set DATABASE_RUNTIME_PASSWORD}"
migration_password="${DATABASE_MIGRATION_PASSWORD:?Set DATABASE_MIGRATION_PASSWORD}"

# The roles named in the deployment's database URLs win: they are created
# here with those URLs' passwords (and adopted - including the superuser -
# when they already exist), so the connection strings from the secrets are
# the single source of truth for database credentials.
runtime_role="${DATABASE_RUNTIME_ROLE:-clinic_runtime}"
migration_role="${DATABASE_MIGRATION_ROLE:-clinic_migrator}"
for role in "$runtime_role" "$migration_role"; do
  if ! [[ "$role" =~ ^[a-z_][a-z0-9_]{0,62}$ ]]; then
    echo "Invalid role name in the database URLs: '${role}'" >&2
    exit 1
  fi
done

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
  CREATE SCHEMA IF NOT EXISTS appointment_svc;
  CREATE SCHEMA IF NOT EXISTS identity_svc;
  CREATE SCHEMA IF NOT EXISTS pharmacy_svc;
  CREATE SCHEMA IF NOT EXISTS billing_svc;
  CREATE SCHEMA IF NOT EXISTS reporting_svc;
  CREATE SCHEMA IF NOT EXISTS notification_svc;
  CREATE SCHEMA IF NOT EXISTS laboratory_svc;
  CREATE SCHEMA IF NOT EXISTS clinical_svc;
  CREATE SCHEMA IF NOT EXISTS maternity_svc;
  CREATE SCHEMA IF NOT EXISTS patient_svc;
EOSQL

# Shared login roles used by the production stack: every runtime service
# connects as $runtime_role and every migrator job as $migration_role
# (docker-compose.prod.yml shares one DATABASE_URL / DATABASE_MIGRATION_URL).
if ! psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -t -A -c "SELECT 1 FROM pg_roles WHERE rolname='${runtime_role}'" | grep -q 1; then
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "CREATE ROLE ${runtime_role} LOGIN PASSWORD '${runtime_password}'"
else
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "ALTER ROLE ${runtime_role} PASSWORD '${runtime_password}'"
fi

if ! psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -t -A -c "SELECT 1 FROM pg_roles WHERE rolname='${migration_role}'" | grep -q 1; then
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "CREATE ROLE ${migration_role} LOGIN PASSWORD '${migration_password}'"
else
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "ALTER ROLE ${migration_role} PASSWORD '${migration_password}'"
fi

# Objects the shared migration role creates (service migrations and the seed
# migrations at the bottom) are granted to the shared runtime role here; the
# same default privileges are set per service schema in the loop below.
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<EOSQL
    GRANT CREATE ON SCHEMA public TO ${migration_role};
    -- Migrators create schemas too (PatientService's chain starts in the
    -- legacy patient_db schema before its rename migration).
    GRANT CREATE ON DATABASE ${POSTGRES_DB} TO ${migration_role};
    ALTER DEFAULT PRIVILEGES FOR ROLE ${migration_role} IN SCHEMA public
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${runtime_role};
    ALTER DEFAULT PRIVILEGES FOR ROLE ${migration_role} IN SCHEMA public
      GRANT USAGE, SELECT ON SEQUENCES TO ${runtime_role};
    -- Without a schema clause these also cover objects the shared migration
    -- role creates under legacy schema names (PatientService builds in
    -- patient_db before its rename migration lands it in patient_svc).
    ALTER DEFAULT PRIVILEGES FOR ROLE ${migration_role}
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${runtime_role};
    ALTER DEFAULT PRIVILEGES FOR ROLE ${migration_role}
      GRANT USAGE, SELECT ON SEQUENCES TO ${runtime_role};
EOSQL

for service in appointment identity pharmacy billing reporting notification laboratory clinical maternity patient; do
  schema="${service}_svc"

  if ! psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -t -A -c "SELECT 1 FROM pg_roles WHERE rolname='${service}_runtime'" | grep -q 1; then
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "CREATE ROLE ${service}_runtime LOGIN PASSWORD '${runtime_password}'"
  else
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "ALTER ROLE ${service}_runtime PASSWORD '${runtime_password}'"
  fi

  if ! psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -t -A -c "SELECT 1 FROM pg_roles WHERE rolname='${service}_migrator'" | grep -q 1; then
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "CREATE ROLE ${service}_migrator LOGIN PASSWORD '${migration_password}'"
  else
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "ALTER ROLE ${service}_migrator PASSWORD '${migration_password}'"
  fi

  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<EOSQL
    GRANT CONNECT ON DATABASE ${POSTGRES_DB} TO ${service}_runtime, ${service}_migrator, ${runtime_role}, ${migration_role};
    GRANT USAGE ON SCHEMA ${schema} TO ${service}_runtime, ${runtime_role};
    GRANT USAGE, CREATE ON SCHEMA ${schema} TO ${service}_migrator, ${migration_role};
    ALTER SCHEMA ${schema} OWNER TO ${service}_migrator;
    ALTER DEFAULT PRIVILEGES FOR ROLE ${service}_migrator IN SCHEMA ${schema}
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${service}_runtime;
    ALTER DEFAULT PRIVILEGES FOR ROLE ${service}_migrator IN SCHEMA ${schema}
      GRANT USAGE, SELECT ON SEQUENCES TO ${service}_runtime;
    ALTER DEFAULT PRIVILEGES FOR ROLE ${migration_role} IN SCHEMA ${schema}
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${runtime_role};
    ALTER DEFAULT PRIVILEGES FOR ROLE ${migration_role} IN SCHEMA ${schema}
      GRANT USAGE, SELECT ON SEQUENCES TO ${runtime_role};
    -- Heal tables that already exist (e.g. after PatientService's rename
    -- migration lands legacy patient_db objects in this schema): default
    -- privileges only cover objects created later.
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ${schema} TO ${service}_runtime, ${runtime_role};
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA ${schema} TO ${service}_runtime, ${runtime_role};
EOSQL
done

# Objects the production migration tooling expects a database administrator
# to provision up front: PatientService's production migrator refuses to run
# without public.schema_migrations. Provisioned here - at first boot and on
# every re-run - and granted to the shared migration and runtime roles.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<EOSQL
  CREATE TABLE IF NOT EXISTS public.schema_migrations(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.schema_migrations TO ${migration_role};
  GRANT SELECT ON public.schema_migrations TO ${runtime_role};
EOSQL

# Seed migrations run as the shared migration role so it owns the seed
# objects (later migrations may alter them) and the default privileges above
# grant the shared runtime role access automatically. They are skipped when
# their marker tables already exist so the script can be re-run safely.
if ! psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -t -A -c "SELECT to_regclass('public.billing_service_tariffs')" | grep -q billing_service_tariffs; then
  psql -v ON_ERROR_STOP=1 --username "${migration_role}" --dbname "$POSTGRES_DB" -f /opt/migrations/billing/001_billing_core.sql
fi
if ! psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -t -A -c "SELECT to_regclass('public.reporting_event_inbox')" | grep -q reporting_event_inbox; then
  psql -v ON_ERROR_STOP=1 --username "${migration_role}" --dbname "$POSTGRES_DB" -f /opt/migrations/reporting/001_reporting_read_model.sql
fi
