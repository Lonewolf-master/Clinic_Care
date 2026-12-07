import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const LOCK_KEY = 'reporting-service:migrations';
const LEDGER = 'public.reporting_schema_migrations';
// A database where a file was applied by hand before this runner existed: the named table proves it, so the file
// is recorded instead of re-run (its statements are not repeat-safe).
const APPLIED_IF_TABLE_EXISTS = {
  '001_reporting_read_model.sql': 'public.reporting_event_inbox',
};

const checksum = (sql) => createHash('sha256').update(sql).digest('hex');

/**
 * Applies migrations/NNN_*.sql in order, once each, recording name and checksum in public.reporting_schema_migrations.
 * A session advisory lock serialises concurrent runners. Each file manages its own transaction (BEGIN … COMMIT).
 * A recorded file whose content changed stops the run: migrations are append-only.
 * Returns { applied: [...], adopted: [...] }.
 */
export async function migrate(pool, directory, logger = console) {
  const files = (await readdir(directory)).filter((name) => /^\d+_.+\.sql$/.test(name)).sort();
  const client = await pool.connect();
  const applied = [];
  const adopted = [];
  try {
    await client.query('SELECT pg_advisory_lock(hashtext($1))', [LOCK_KEY]);
    await client.query(`CREATE TABLE IF NOT EXISTS ${LEDGER} (
      name TEXT PRIMARY KEY, checksum CHAR(64) NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    for (const name of files) {
      const sql = await readFile(path.join(directory, name), 'utf8');
      const sum = checksum(sql);
      const { rows } = await client.query(`SELECT checksum FROM ${LEDGER} WHERE name = $1`, [name]);
      if (rows.length) {
        if (rows[0].checksum.trim() !== sum) throw new Error(`Migration ${name} changed after it was applied`);
        continue;
      }
      const marker = APPLIED_IF_TABLE_EXISTS[name];
      if (marker) {
        const { rows: found } = await client.query('SELECT to_regclass($1) IS NOT NULL AS present', [marker]);
        if (found[0]?.present) {
          await client.query(`INSERT INTO ${LEDGER} (name, checksum) VALUES ($1, $2)`, [name, sum]);
          adopted.push(name);
          logger.info?.(`Recorded ${name} (already applied by hand)`);
          continue;
        }
      }
      await client.query(sql);
      await client.query(`INSERT INTO ${LEDGER} (name, checksum) VALUES ($1, $2)`, [name, sum]);
      applied.push(name);
      logger.info?.(`Applied ${name}`);
    }
    if (!applied.length && !adopted.length) logger.info?.('No pending reporting migrations');
    return { applied, adopted };
  } finally {
    await client.query('SELECT pg_advisory_unlock(hashtext($1))', [LOCK_KEY]).catch(() => {});
    client.release();
  }
}
