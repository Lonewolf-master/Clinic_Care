import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { migrate } from '../src/db/migrate.js';
import { READ_MODEL_TRIGGERS } from '../src/db/read-model.js';

const quiet = { info() {} };

const ALL_TABLES = Object.keys(READ_MODEL_TRIGGERS);
const ALL_TRIGGERS = Object.values(READ_MODEL_TRIGGERS);

/** Fake pool with a ledger, existing tables and enabled triggers; records every statement it receives. */
function fakePool({ ledger = new Map(), tables = new Set(), triggers = new Set() } = {}) {
  const statements = [];
  const client = {
    async query(sql, values = []) {
      statements.push(sql);
      if (sql.startsWith('SELECT checksum')) return { rows: ledger.has(values[0]) ? [{ checksum: ledger.get(values[0]) }] : [] };
      if (sql.startsWith('INSERT INTO public.reporting_schema_migrations')) { ledger.set(values[0], values[1]); return { rows: [] }; }
      if (sql.startsWith('SELECT to_regclass')) return { rows: [{ present: tables.has(values[0]) }] };
      if (sql.startsWith('SELECT t.name AS table_name')) {
        return { rows: values[0].map((name, index) => ({
          table_name: name, table_present: tables.has(`public.${name}`), trigger_present: triggers.has(values[1][index]),
        })) };
      }
      if (sql.includes('CREATE TABLE reporting_event_inbox')) tables.add('public.reporting_event_inbox');
      return { rows: [] };
    },
    release() { client.released = true; },
  };
  return { statements, ledger, tables, client, connect: async () => client };
}

async function migrationsDir(files) {
  const dir = await mkdtemp(path.join(tmpdir(), 'reporting-migrations-'));
  for (const [name, sql] of Object.entries(files)) await writeFile(path.join(dir, name), sql);
  return dir;
}

const FIRST = 'BEGIN;\nCREATE TABLE reporting_event_inbox (event_id UUID PRIMARY KEY);\nCOMMIT;\n';

test('applies pending files once, in order, under an advisory lock', async () => {
  const dir = await migrationsDir({ '002_more.sql': 'SELECT 2;', '001_reporting_read_model.sql': FIRST, 'notes.txt': 'x' });
  const pool = fakePool();
  assert.deepEqual(await migrate(pool, dir, quiet), { applied: ['001_reporting_read_model.sql', '002_more.sql'], adopted: [] });
  assert.match(pool.statements[0], /pg_advisory_lock/);
  assert.ok(pool.statements.indexOf(FIRST) < pool.statements.indexOf('SELECT 2;'));
  assert.match(pool.statements.at(-1), /pg_advisory_unlock/);
  assert.equal(pool.client.released, true);

  const again = await migrate(pool, dir, quiet);
  assert.deepEqual(again, { applied: [], adopted: [] });
  assert.equal(pool.statements.filter((sql) => sql === FIRST).length, 1);
});

test('records a complete hand-applied read model without re-running it', async () => {
  const dir = await migrationsDir({ '001_reporting_read_model.sql': FIRST });
  const pool = fakePool({ tables: new Set(ALL_TABLES.map((name) => `public.${name}`)), triggers: new Set(ALL_TRIGGERS) });
  assert.deepEqual(await migrate(pool, dir, quiet), { applied: [], adopted: ['001_reporting_read_model.sql'] });
  assert.ok(!pool.statements.includes(FIRST));
  assert.ok(pool.ledger.has('001_reporting_read_model.sql'));
});

test('refuses to record a hand-applied read model whose append-only triggers are missing', async () => {
  const dir = await migrationsDir({ '001_reporting_read_model.sql': FIRST });
  const pool = fakePool({
    tables: new Set(ALL_TABLES.map((name) => `public.${name}`)),
    triggers: new Set(ALL_TRIGGERS.filter((name) => name !== 'revenue_facts_immutable')),
  });
  await assert.rejects(migrate(pool, dir, quiet), /only partly installed \(missing trigger revenue_facts_immutable\)/);
  assert.equal(pool.ledger.size, 0);
  assert.ok(!pool.statements.includes(FIRST));
});

test('refuses a hand-applied read model with a missing table', async () => {
  const dir = await migrationsDir({ '001_reporting_read_model.sql': FIRST });
  const tables = new Set(ALL_TABLES.map((name) => `public.${name}`));
  tables.delete('public.report_generation_logs');
  const pool = fakePool({ tables, triggers: new Set(ALL_TRIGGERS) });
  await assert.rejects(migrate(pool, dir, quiet), /missing table report_generation_logs/);
  assert.equal(pool.ledger.size, 0);
});

test('stops when an applied file was edited, and still releases the lock', async () => {
  const dir = await migrationsDir({ '001_reporting_read_model.sql': `${FIRST}-- edited\n` });
  const pool = fakePool({ ledger: new Map([['001_reporting_read_model.sql', '0'.repeat(64)]]) });
  await assert.rejects(migrate(pool, dir, quiet), /changed after it was applied/);
  assert.match(pool.statements.at(-1), /pg_advisory_unlock/);
  assert.equal(pool.client.released, true);
});

test('the job leaves a non-local database alone unless the reviewed step approves it', async () => {
  const cli = fileURLToPath(new URL('../src/db/migrate-cli.js', import.meta.url));
  const env = { ...process.env, DATABASE_URL: 'postgres://u:p@db.example.test:5432/reporting?sslmode=verify-full', DATABASE_TLS_DISABLED_HOST: 'postgres' };
  delete env.REPORTING_MIGRATIONS_APPROVED;
  const { stdout } = await promisify(execFile)(process.execPath, [cli], { env });
  assert.match(stdout, /Skipped reporting migrations: db\.example\.test is not the local compose database/);
});
