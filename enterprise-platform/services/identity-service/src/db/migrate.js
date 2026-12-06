import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MIGRATIONS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');
const LOCK_KEY = 4_200_909; // stable advisory-lock key for identity-svc (must differ from other services sharing the database)

/** Migration files not yet recorded in schema_migrations (readiness check). */
export async function pendingMigrations(db) {
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql'));
  let applied = [];
  try {
    ({ rows: applied } = await db.query('SELECT name FROM schema_migrations'));
  } catch (err) {
    if (err.code === '42P01') return files.sort(); // table missing: nothing applied yet
    throw err;
  }
  const done = new Set(applied.map((r) => r.name));
  return files.filter((f) => !done.has(f)).sort();
}

/**
 * Applies pending `migrations/*.sql` files, in filename order, to the
 * service's private schema. Each file runs in its own transaction. An
 * advisory lock stops two replicas from migrating at the same time.
 * `until` (a migration filename) stops after that file — used by tests that
 * check a later migration against data in the earlier schema.
 */
export async function migrate(pool, { dbSchema, log = () => {}, until = null }) {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    const schema = await client.query('SELECT 1 FROM pg_namespace WHERE nspname = $1', [dbSchema]);
    if (!schema.rowCount) await client.query(`CREATE SCHEMA ${dbSchema}`);
    await client.query(`SET search_path TO ${dbSchema}`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name       TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);

    const { rows } = await client.query('SELECT name FROM schema_migrations');
    const applied = new Set(rows.map((r) => r.name));
    const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort()
      .filter((f) => until === null || f <= until);

    const ran = [];
    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw new Error(`Migration ${file} failed: ${err.message}`, { cause: err });
      }
      log(`applied migration ${file}`);
      ran.push(file);
    }
    return ran;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => {});
    client.release();
  }
}
