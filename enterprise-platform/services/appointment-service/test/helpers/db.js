import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createPool } from '../../src/db/pool.js';
import { migrate } from '../../src/db/migrate.js';

export const TEST_SCHEMA = 'appointment_svc_test';
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'postgres://clinic:clinic@localhost:5433/clinic_care';

/** Fresh, fully migrated schema for a test file. Tests never touch the real appointment_svc schema. */
export async function setupTestDb() {
  const admin = createPool({ databaseUrl: TEST_DATABASE_URL, dbSchema: 'public' });
  await admin.query(`DROP SCHEMA IF EXISTS ${TEST_SCHEMA} CASCADE`);
  await admin.end();

  const pool = createPool({ databaseUrl: TEST_DATABASE_URL, dbSchema: TEST_SCHEMA });
  await migrate(pool, { dbSchema: TEST_SCHEMA });
  return pool;
}

const SEED_SQL = readFileSync(
  fileURLToPath(new URL('../../migrations/002_seed_default_schedule_config.sql', import.meta.url)),
  'utf8',
);

/** Empties the data tables and restores the default seeded schedule config. */
export async function truncateAll(pool) {
  await pool.query('TRUNCATE queue_entries, appointment_history, appointments, audit_logs, schedule_configs, outbox_events, processed_events');
  await pool.query(SEED_SQL);
}
