import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { migrate } from '../../src/db/migrate.js';

const connectionString = process.env.MATERNITY_TEST_DATABASE_URL;
const enabled = Boolean(connectionString);
if (connectionString) {
  const database = new URL(connectionString).pathname.slice(1);
  if (!database.endsWith('_test')) throw new Error('MATERNITY_TEST_DATABASE_URL must target a database ending in _test');
}

describe.skipIf(!enabled)('PostgreSQL schema integration (CMP-MAT-01..12)', () => {
  it('applies migrations and creates service-owned tables without cross-schema references', async () => {
    const pool = new pg.Pool({ connectionString, options: '-c search_path=maternity_db' });
    try {
      await migrate(pool);
      const { rows } = await pool.query(
        `SELECT table_name FROM information_schema.tables
          WHERE table_schema = 'maternity_db' AND table_type = 'BASE TABLE'`,
      );
      const tables = new Set(rows.map(({ table_name }) => table_name));
      for (const table of [
        'pregnancies', 'antenatal_visits', 'anc_schedules', 'labour_episodes',
        'partograph_observations', 'delivery_records', 'outbox_events',
      ]) expect(tables.has(table)).toBe(true);
      const foreignKeys = await pool.query(
        `SELECT DISTINCT ccu.table_schema FROM information_schema.table_constraints tc
         JOIN information_schema.constraint_column_usage ccu
           ON tc.constraint_name = ccu.constraint_name AND tc.constraint_schema = ccu.constraint_schema
         WHERE tc.table_schema = 'maternity_db' AND tc.constraint_type = 'FOREIGN KEY'`,
      );
      expect(foreignKeys.rows.every((row) => row.table_schema === 'maternity_db')).toBe(true);
    } finally {
      await pool.end();
    }
  });
});
