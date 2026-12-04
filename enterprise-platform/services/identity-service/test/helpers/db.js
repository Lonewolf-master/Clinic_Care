import { createPool } from '../../src/db/pool.js';
import { migrate } from '../../src/db/migrate.js';

export const TEST_SCHEMA = 'identity_svc_test';
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'postgres://clinic:clinic@localhost:5433/clinic_care';

/** Pool on the test schema. Tests never touch the real identity_svc schema. */
export const testPool = () => createPool({ databaseUrl: TEST_DATABASE_URL, dbSchema: TEST_SCHEMA });

/**
 * Drops and re-migrates the test schema. audit_logs cannot be truncated (SRS-SEC-10 trigger),
 * so a clean slate means a new schema.
 */
export async function resetDb() {
  const admin = createPool({ databaseUrl: TEST_DATABASE_URL, dbSchema: 'public' });
  await admin.query(`DROP SCHEMA IF EXISTS ${TEST_SCHEMA} CASCADE`);
  await admin.end();
  const pool = testPool();
  await migrate(pool, { dbSchema: TEST_SCHEMA });
  await pool.end();
}
