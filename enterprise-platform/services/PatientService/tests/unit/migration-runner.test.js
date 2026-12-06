// WHAT: Verifies the migration runner's ledger handling: one-time legacy import, mirroring, and refusal to guess.
// COVERS: schema lifecycle, ledger move from public.schema_migrations to patient_db.schema_migrations
// USES: runMigrations with an in-memory fake of the database adapter and a temporary migrations directory
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runMigrations } from '../../src/db/migrate.js';

const OLD = new Date('2025-01-01T00:00:00Z');
let directory;

beforeAll(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'patient-migrations-'));
  await writeFile(path.join(directory, '001_first.sql'), '-- first');
  await writeFile(path.join(directory, '002_second.sql'), '-- second');
});
afterAll(() => rm(directory, { recursive: true, force: true }));

/** Fake adapter: understands exactly the statements the runner issues; anything else is migration SQL. */
function fakeDb({ ledger = [], legacy = null, readable = true, writable = true } = {}) {
  const state = { ledger: new Map(ledger), legacy: legacy && new Map(legacy), executed: [], legacyReads: 0 };
  const tx = {
    async query(sql, params = []) {
      if (/pg_advisory_xact_lock|^CREATE /.test(sql)) return { rows: [] };
      if (sql.includes('to_regclass')) {
        const present = Boolean(state.legacy);
        return { rows: [{ present, readable: present && readable, writable: present && writable }] };
      }
      if (sql.includes('FROM patient_db.schema_migrations LIMIT 1')) return { rows: state.ledger.size ? [{}] : [] };
      if (sql.includes('SELECT name, applied_at FROM public.schema_migrations')) {
        state.legacyReads += 1;
        if (!readable) throw new Error('permission denied for table schema_migrations');
        for (const [name, at] of state.legacy) if (params[0].includes(name) && !state.ledger.has(name)) state.ledger.set(name, at);
        return { rows: [] };
      }
      if (sql.includes('SELECT 1 FROM patient_db.schema_migrations WHERE name=$1')) return { rows: state.ledger.has(params[0]) ? [{}] : [] };
      if (sql.startsWith('INSERT INTO patient_db.schema_migrations(name)')) { state.ledger.set(params[0], 'now'); return { rows: [] }; }
      if (sql.startsWith('INSERT INTO public.schema_migrations')) {
        if (!writable) throw new Error('permission denied for table schema_migrations');
        if (!state.legacy.has(params[0])) state.legacy.set(params[0], 'now');
        return { rows: [] };
      }
      state.executed.push(sql);
      return { rows: [] };
    }
  };
  return { state, db: { withTransaction: (work) => work(tx) } };
}

describe('migration runner ledger', () => {
  it('applies everything on a fresh database', async () => {
    const { db, state } = fakeDb();
    expect(await runMigrations(db, { directory })).toEqual(['001_first.sql', '002_second.sql']);
    expect(state.executed).toEqual(['-- first', '-- second']);
  });

  it('imports the legacy history once, keeping timestamps, and does not replay it', async () => {
    const { db, state } = fakeDb({ legacy: [['001_first.sql', OLD], ['other_service.sql', OLD]] });
    expect(await runMigrations(db, { directory })).toEqual(['002_second.sql']);
    expect(state.ledger.get('001_first.sql')).toBe(OLD);
    expect(state.ledger.has('other_service.sql')).toBe(false);
    expect(state.executed).toEqual(['-- second']);
  });

  it('mirrors newly applied files into the legacy ledger so an older runner does not replay them', async () => {
    const { db, state } = fakeDb({ legacy: [['001_first.sql', OLD]] });
    await runMigrations(db, { directory });
    expect([...state.legacy.keys()]).toEqual(['001_first.sql', '002_second.sql']);
  });

  it('does not read the legacy ledger again once the new ledger has rows', async () => {
    const { db, state } = fakeDb({
      ledger: [['001_first.sql', OLD], ['002_second.sql', OLD]], legacy: [['001_first.sql', OLD]], readable: false, writable: false
    });
    expect(await runMigrations(db, { directory })).toEqual([]);
    expect(state.legacyReads).toBe(0);
  });

  it('refuses to guess when the legacy ledger exists but cannot be read on first run', async () => {
    const { db, state } = fakeDb({ legacy: [['001_first.sql', OLD]], readable: false });
    await expect(runMigrations(db, { directory })).rejects.toThrow(/Cannot read public\.schema_migrations/);
    expect(state.executed).toEqual([]);
  });

  it('warns when newly applied files cannot be mirrored into the legacy ledger', async () => {
    const { db } = fakeDb({ ledger: [['001_first.sql', OLD]], legacy: [['001_first.sql', OLD]], writable: false });
    const warnings = [];
    await runMigrations(db, { directory, logger: { info() {}, warn: (fields) => warnings.push(fields.migrations) } });
    expect(warnings).toEqual([['002_second.sql']]);
  });
});
