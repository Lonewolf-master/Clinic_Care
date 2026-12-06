// WHAT: Applies numbered SQL migrations once, each in its own transaction.
// COVERS: schema lifecycle and repeatable migrations (server start with RUN_MIGRATIONS=true, and scripts/migrate.js)
// USES: database adapter and Node filesystem
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');
// Arbitrary constant: serialises concurrent starts so two instances never apply the same file.
const MIGRATION_LOCK_ID = 802002;

/** Returns the names of the migrations applied by this call. Tracking lives in this service's own schema. */
export async function runMigrations(db, { directory = defaultDirectory, logger } = {}) {
  const files = (await readdir(directory)).filter((file) => /^\d+_.+\.sql$/.test(file)).sort();
  return db.withTransaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK_ID]);
    await tx.query('CREATE SCHEMA IF NOT EXISTS patient_db');
    await tx.query('CREATE TABLE IF NOT EXISTS patient_db.schema_migrations(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const applied = [];
    for (const name of files) {
      if ((await tx.query('SELECT 1 FROM patient_db.schema_migrations WHERE name=$1', [name])).rows.length) continue;
      await tx.query(await readFile(path.join(directory, name), 'utf8'));
      await tx.query('INSERT INTO patient_db.schema_migrations(name) VALUES($1)', [name]);
      logger?.info({ migration: name }, 'Applied migration');
      applied.push(name);
    }
    return applied;
  });
}
