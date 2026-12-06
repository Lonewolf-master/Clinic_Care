// WHAT: Applies pending numbered SQL migrations once, together in one transaction under an advisory lock.
// COVERS: schema lifecycle; run as a deployment step (scripts/migrate.js, npm run migrate), never by the server
// USES: database adapter and Node filesystem
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');
// Arbitrary constant: serialises concurrent runs of this runner so two never apply the same file.
const MIGRATION_LOCK_ID = 802002;
const LEGACY_LEDGER = 'public.schema_migrations';

/**
 * Returns the names of the migrations applied by this call. Tracking lives in patient_db.schema_migrations.
 *
 * Releases before this one recorded applied files in public.schema_migrations (the legacy ledger):
 * - Import: only while the new ledger is still empty, this service's rows are copied from the legacy ledger with
 *   their original applied_at, so an already-migrated database is not replayed. After that the legacy ledger is
 *   not read again, so a runtime role without access to it does not block later runs.
 * - Mirror: when the legacy ledger exists and this role may insert into it, newly applied files are also recorded
 *   there, so an older runner used during a rollback does not treat them as pending.
 */
export async function runMigrations(db, { directory = defaultDirectory, logger } = {}) {
  const files = (await readdir(directory)).filter((file) => /^\d+_.+\.sql$/.test(file)).sort();
  return db.withTransaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK_ID]);
    await tx.query('CREATE SCHEMA IF NOT EXISTS patient_db');
    await tx.query('CREATE TABLE IF NOT EXISTS patient_db.schema_migrations(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const legacy = (await tx.query(
      `SELECT to_regclass($1) IS NOT NULL AS present,
              to_regclass($1) IS NOT NULL AND has_table_privilege($1, 'SELECT') AS readable,
              to_regclass($1) IS NOT NULL AND has_table_privilege($1, 'INSERT') AS writable`, [LEGACY_LEDGER]
    )).rows[0];
    const ledgerEmpty = !(await tx.query('SELECT 1 FROM patient_db.schema_migrations LIMIT 1')).rows.length;
    if (ledgerEmpty && legacy.present) {
      if (!legacy.readable) {
        // Guessing here would replay migrations on an already-migrated database: stop with a clear cause instead.
        throw new Error(`Cannot read ${LEGACY_LEDGER} to import the migration history: run the migration with a role that can, or copy its rows into patient_db.schema_migrations`);
      }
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
      if (legacy.writable) {
        await tx.query('INSERT INTO public.schema_migrations(name) VALUES($1) ON CONFLICT (name) DO NOTHING', [name]);
      }
      logger?.info({ migration: name }, 'Applied migration');
      applied.push(name);
    }
    if (applied.length && legacy.present && !legacy.writable) {
      logger?.warn({ migrations: applied }, `Not recorded in ${LEGACY_LEDGER}: do not run an older migration runner against this database`);
    }
    return applied;
  });
}
