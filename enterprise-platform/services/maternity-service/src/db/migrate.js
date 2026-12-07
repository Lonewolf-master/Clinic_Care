import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MIGRATIONS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');
const LOCK_KEY = 804_008;

export async function migrate(pool, { log = () => {} } = {}) {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    // Create the schema only when it is missing: even `CREATE SCHEMA IF NOT EXISTS` needs database-level CREATE,
    // which a production migration role should not hold. There, the DBA creates maternity_db owned by that role
    // (docs/05-operations/deployment.md); locally the compose superuser creates it here.
    const { rows: [schema] } = await client.query("SELECT to_regnamespace('maternity_db') IS NOT NULL AS present");
    if (!schema.present) await client.query('CREATE SCHEMA maternity_db');
    await client.query('SET search_path TO maternity_db');
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const { rows } = await client.query('SELECT name FROM schema_migrations');
    const applied = new Set(rows.map(({ name }) => name));
    const files = (await readdir(MIGRATIONS_DIR)).filter((name) => /^\d+_.+\.sql$/.test(name)).sort();
    const results = [];
    for (const name of files) {
      if (applied.has(name)) continue;
      const sql = await readFile(path.join(MIGRATIONS_DIR, name), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw new Error(`Migration ${name} failed`, { cause: error });
      }
      results.push(name);
      log(`applied ${name}`);
    }
    return results;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => {});
    client.release();
  }
}
