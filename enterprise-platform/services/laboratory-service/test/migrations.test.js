import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../src/db/pool.js';
import { migrate } from '../src/db/migrate.js';
import { TEST_DATABASE_URL } from './helpers/db.js';

// Upgrade path: a database migrated to 004 that already holds released, cancelled and pending requests.
// Uses its own throwaway schema, created and dropped here, on the local test database.
const SCHEMA = 'laboratory_svc_upgrade_test';
let admin;
let pool;

beforeAll(async () => {
  admin = createPool({ databaseUrl: TEST_DATABASE_URL, dbSchema: 'public' });
  await admin.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
  pool = createPool({ databaseUrl: TEST_DATABASE_URL, dbSchema: SCHEMA });
  await migrate(pool, { dbSchema: SCHEMA, until: '004_result_notes.sql' });
});

afterAll(async () => {
  await pool?.end();
  await admin?.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
  await admin?.end();
});

async function insertRequest(status, extra = {}) {
  const { rows: [t] } = await pool.query(
    `INSERT INTO test_catalogue (test_code, test_name, specimen_type, created_by) VALUES ($1, 'Haemoglobin', 'Blood', $2) RETURNING test_id`,
    [`HB${Math.floor(Math.random() * 1e6)}`, randomUUID()],
  );
  const id = randomUUID();
  const row = {
    lab_request_id: id, encounter_id: randomUUID(), patient_id: randomUUID(), requested_by: randomUUID(), requested_at: new Date(),
    test_id: t.test_id, test_code: 'HB', test_name: 'Haemoglobin', status, ...extra,
  };
  const cols = Object.keys(row);
  await pool.query(`INSERT INTO lab_request (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(row));
  return id;
}

describe('migration 005 on a database with existing requests', () => {
  it('applies when released and cancelled results exist, leaving them unchanged and numbering open results', async () => {
    const now = new Date();
    const result = { specimen_received_at: now, result_value: 'ciphertext', result_entered_at: now, result_entered_by: randomUUID() };
    const released = await insertRequest('AVAILABLE', { ...result, validated_by: randomUUID(), validated_at: now, released_at: now });
    const cancelled = await insertRequest('CANCELLED', { cancelled_at: now, cancellation_reason: 'Duplicate', cancelled_by: randomUUID() });
    const pending = await insertRequest('RESULT_PENDING_VALIDATION', result);
    const waiting = await insertRequest('REQUESTED');
    const { rows: [before] } = await pool.query('SELECT updated_at FROM lab_request WHERE lab_request_id = $1', [released]);

    await migrate(pool, { dbSchema: SCHEMA });

    const read = async (id) => (await pool.query('SELECT result_revision, updated_at FROM lab_request WHERE lab_request_id = $1', [id])).rows[0];
    expect((await read(released)).result_revision).toBe(0);
    expect((await read(released)).updated_at).toEqual(before.updated_at);
    expect((await read(cancelled)).result_revision).toBe(0);
    expect((await read(pending)).result_revision).toBe(1);
    expect((await read(waiting)).result_revision).toBe(0);

    // Released results stay immutable after the upgrade.
    await expect(pool.query("UPDATE lab_request SET result_notes = 'x' WHERE lab_request_id = $1", [released])).rejects.toThrow(/can no longer change/);
    const { rows } = await pool.query("SELECT 1 FROM schema_migrations WHERE name = '005_result_revision.sql'");
    expect(rows).toHaveLength(1);
  });
});
