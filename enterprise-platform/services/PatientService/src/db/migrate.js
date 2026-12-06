// WHAT: Applies pending numbered SQL migrations once, together in one transaction under an advisory lock.
// COVERS: schema lifecycle; run as a deployment step (scripts/migrate.js, npm run migrate), never by the server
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
    // Releases before this one recorded this service's migrations in public.schema_migrations. Carry those rows
    // over (original timestamps kept) so an already-migrated database is not replayed. Only this service's file
    // names are copied; the old table is left in place for older CLIs.
    if ((await tx.query("SELECT to_regclass('public.schema_migrations') IS NOT NULL AS present")).rows[0].present) {
      await tx.query(
        `INSERT INTO patient_db.schema_migrations(name, applied_at)
         SELECT name, applied_at FROM public.schema_migrations WHERE name = ANY($1::text[])
         ON CONFLICT (name) DO NOTHING`, [files]
      );
    }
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
