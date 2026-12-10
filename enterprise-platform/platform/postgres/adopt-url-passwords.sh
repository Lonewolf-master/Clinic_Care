#!/bin/sh
# The database URLs are the single source of truth for credentials: the
# passwords of the roles the URLs name must be the ones the URLs carry.
# init-db.sh adopts them only when the data volume is first created; this
# runs on every deploy so a URL-password rotation - or a volume initialized
# before the adoption logic existed - always ends up matching the URLs,
# with no data loss and no volume reset. Idempotent: setting a password to
# its current value is a no-op. Runs on the deployment host, in the
# directory that holds .env and docker-compose.prod.yml; the passwords are
# read from .env and piped to psql over stdin, never on a command line.
set -e

env_file=.env
get() { sed -n "s/^$1=//p" "$env_file" | head -1 | sed 's/\$\$/\$/g'; }

pg_user="$(get POSTGRES_USER)"
pg_user="${pg_user:-clinic}"

adopt() {
  role="$(get "$1")"
  pw="$(get "$2")"
  [ -n "$role" ] && [ -n "$pw" ] || return 0
  if ! printf '%s' "$role" | grep -Eq '^[a-z_][a-z0-9_]{0,62}$'; then
    echo "Invalid role name in the database URLs: '$role'" >&2
    exit 1
  fi
  esc=$(printf '%s' "$pw" | sed "s/'/''/g")
  exists=$(printf "SELECT 1 FROM pg_roles WHERE rolname='%s';\n" "$role" \
    | docker compose -f docker-compose.prod.yml exec -T postgres \
        psql -v ON_ERROR_STOP=1 -U "$pg_user" -d postgres -t -A)
  if [ "$exists" = "1" ]; then
    sql=$(printf "ALTER ROLE \"%s\" PASSWORD '%s';\n" "$role" "$esc")
  else
    sql=$(printf "CREATE ROLE \"%s\" LOGIN PASSWORD '%s';\n" "$role" "$esc")
  fi
  printf '%s\n' "$sql" \
    | docker compose -f docker-compose.prod.yml exec -T postgres \
        psql -v ON_ERROR_STOP=1 -U "$pg_user" -d postgres
}

adopt DATABASE_RUNTIME_ROLE DATABASE_RUNTIME_PASSWORD
adopt DATABASE_MIGRATION_ROLE DATABASE_MIGRATION_PASSWORD
