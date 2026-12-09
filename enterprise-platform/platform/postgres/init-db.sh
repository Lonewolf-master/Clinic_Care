#!/usr/bin/env bash
set -euo pipefail

runtime_password="${DATABASE_RUNTIME_PASSWORD:?Set DATABASE_RUNTIME_PASSWORD}"
migration_password="${DATABASE_MIGRATION_PASSWORD:?Set DATABASE_MIGRATION_PASSWORD}"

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
# connects as clinic_runtime and every migrator job as clinic_migrator
# (docker-compose.prod.yml shares one DATABASE_URL / DATABASE_MIGRATION_URL).
if ! psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -tAc -c "SELECT 1 FROM pg_roles WHERE rolname='clinic_runtime'" | grep -q 1; then
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "CREATE ROLE clinic_runtime LOGIN PASSWORD '${runtime_password}'"
else
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "ALTER ROLE clinic_runtime PASSWORD '${runtime_password}'"
fi

if ! psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -tAc -c "SELECT 1 FROM pg_roles WHERE rolname='clinic_migrator'" | grep -q 1; then
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "CREATE ROLE clinic_migrator LOGIN PASSWORD '${migration_password}'"
else
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "ALTER ROLE clinic_migrator PASSWORD '${migration_password}'"
fi

# Objects the shared migration role creates (service migrations and the seed
# migrations at the bottom) are granted to the shared runtime role here; the
# same default privileges are set per service schema in the loop below.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<EOSQL
  GRANT CREATE ON SCHEMA public TO clinic_migrator;
  ALTER DEFAULT PRIVILEGES FOR ROLE clinic_migrator IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO clinic_runtime;
  ALTER DEFAULT PRIVILEGES FOR ROLE clinic_migrator IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO clinic_runtime;
EOSQL

for service in appointment identity pharmacy billing reporting notification laboratory clinical maternity patient; do
  schema="${service}_svc"

  if ! psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -tAc -c "SELECT 1 FROM pg_roles WHERE rolname='${service}_runtime'" | grep -q 1; then
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "CREATE ROLE ${service}_runtime LOGIN PASSWORD '${runtime_password}'"
  else
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "ALTER ROLE ${service}_runtime PASSWORD '${runtime_password}'"
  fi

  if ! psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -tAc -c "SELECT 1 FROM pg_roles WHERE rolname='${service}_migrator'" | grep -q 1; then
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "CREATE ROLE ${service}_migrator LOGIN PASSWORD '${migration_password}'"
  else
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -c "ALTER ROLE ${service}_migrator PASSWORD '${migration_password}'"
  fi

  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<EOSQL
    GRANT CONNECT ON DATABASE ${POSTGRES_DB} TO ${service}_runtime, ${service}_migrator, clinic_runtime, clinic_migrator;
    GRANT USAGE ON SCHEMA ${schema} TO ${service}_runtime, clinic_runtime;
    GRANT USAGE, CREATE ON SCHEMA ${schema} TO ${service}_migrator, clinic_migrator;
    ALTER SCHEMA ${schema} OWNER TO ${service}_migrator;
    ALTER DEFAULT PRIVILEGES FOR ROLE ${service}_migrator IN SCHEMA ${schema}
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${service}_runtime;
    ALTER DEFAULT PRIVILEGES FOR ROLE ${service}_migrator IN SCHEMA ${schema}
      GRANT USAGE, SELECT ON SEQUENCES TO ${service}_runtime;
    ALTER DEFAULT PRIVILEGES FOR ROLE clinic_migrator IN SCHEMA ${schema}
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO clinic_runtime;
    ALTER DEFAULT PRIVILEGES FOR ROLE clinic_migrator IN SCHEMA ${schema}
      GRANT USAGE, SELECT ON SEQUENCES TO clinic_runtime;
EOSQL
done

# Seed migrations run as the shared migration role so it owns the seed
# objects (later migrations may alter them) and the default privileges above
# grant the shared runtime role access automatically. They are skipped when
# their marker tables already exist so the script can be re-run safely.
if ! psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -tAc -c "SELECT to_regclass('public.billing_service_tariffs')" | grep -q billing_service_tariffs; then
  psql -v ON_ERROR_STOP=1 --username clinic_migrator --dbname "$POSTGRES_DB" -f /opt/migrations/billing/001_billing_core.sql
fi
if ! psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -tAc -c "SELECT to_regclass('public.reporting_event_inbox')" | grep -q reporting_event_inbox; then
  psql -v ON_ERROR_STOP=1 --username clinic_migrator --dbname "$POSTGRES_DB" -f /opt/migrations/reporting/001_reporting_read_model.sql
fi
