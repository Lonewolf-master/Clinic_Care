import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { migrate } from '../src/db/migrate.js';

const quiet = { info() {} };

/** Fake pool with a ledger and a set of existing tables; records every statement it receives. */
function fakePool({ ledger = new Map(), tables = new Set() } = {}) {
  const statements = [];
  const client = {
    async query(sql, values = []) {
      statements.push(sql);
      if (sql.startsWith('SELECT checksum')) return { rows: ledger.has(values[0]) ? [{ checksum: ledger.get(values[0]) }] : [] };
      if (sql.startsWith('INSERT INTO public.reporting_schema_migrations')) { ledger.set(values[0], values[1]); return { rows: [] }; }
      if (sql.startsWith('SELECT to_regclass')) return { rows: [{ present: tables.has(values[0]) }] };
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

test('records the read model without re-running it when it was applied by hand', async () => {
  const dir = await migrationsDir({ '001_reporting_read_model.sql': FIRST });
  const pool = fakePool({ tables: new Set(['public.reporting_event_inbox']) });
  assert.deepEqual(await migrate(pool, dir, quiet), { applied: [], adopted: ['001_reporting_read_model.sql'] });
  assert.ok(!pool.statements.includes(FIRST));
  assert.ok(pool.ledger.has('001_reporting_read_model.sql'));
});

test('stops when an applied file was edited, and still releases the lock', async () => {
  const dir = await migrationsDir({ '001_reporting_read_model.sql': `${FIRST}-- edited\n` });
  const pool = fakePool({ ledger: new Map([['001_reporting_read_model.sql', '0'.repeat(64)]]) });
  await assert.rejects(migrate(pool, dir, quiet), /changed after it was applied/);
  assert.match(pool.statements.at(-1), /pg_advisory_unlock/);
  assert.equal(pool.client.released, true);
});
