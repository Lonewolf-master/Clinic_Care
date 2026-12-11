import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { missingReadModelObjects } from './read-model.js';

const LOCK_KEY = 'reporting-service:migrations';
const LEDGER = 'public.reporting_schema_migrations';
// A database where a file was applied by hand before this runner existed: when its marker table is present the file
// is not re-run (its statements are not repeat-safe). It is recorded only if `verify` finds the whole installation,
// triggers included; a partial one stops the run instead of being recorded as complete.
const APPLIED_BY_HAND = {
  '001_reporting_read_model.sql': { marker: 'public.reporting_event_inbox', verify: missingReadModelObjects },
};
// Checked after every run, whether files were applied, adopted or already recorded: a ledger row does not prove the
// schema is still intact (a trigger dropped or disabled later), and the job's success is what admits the service.
const VERIFY_AFTER = { '001_reporting_read_model.sql': missingReadModelObjects };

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
    // The SQL files use unqualified names: pin them to public, where the ledger, readiness and the service look.
    await client.query('SET search_path TO public');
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
      const legacy = APPLIED_BY_HAND[name];
      if (legacy) {
        const { rows: found } = await client.query('SELECT to_regclass($1) IS NOT NULL AS present', [legacy.marker]);
        if (found[0]?.present) {
          const missing = await legacy.verify(client);
          if (missing.length) {
            throw new Error(`${name} is only partly installed (missing ${missing.join(', ')}); repair it through the reviewed migration step`);
          }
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
    for (const name of files) {
      const verify = VERIFY_AFTER[name];
      if (!verify) continue;
      const missing = await verify(client);
      if (missing.length) {
        throw new Error(`${name} is recorded but the schema is incomplete (missing ${missing.join(', ')}); repair it through the reviewed migration step`);
      }
    }
    if (!applied.length && !adopted.length) logger.info?.('No pending reporting migrations');
    return { applied, adopted };
  } finally {
    await client.query('SELECT pg_advisory_unlock(hashtext($1))', [LOCK_KEY]).catch(() => {});
    await client.query('RESET search_path').catch(() => {});
    client.release();
  }
}
