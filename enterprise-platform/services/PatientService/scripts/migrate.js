// WHAT: Applies pending SQL migrations as a controlled deployment step (AGENTS.md §5.4, §13.10).
// COVERS: schema lifecycle (npm run migrate; the patient-service-migrate job in docker-compose)
// USES: shared migration runner; needs only DATABASE_URL and DB_DRIVER, not the service's auth settings
import { createDatabase } from '../src/config/database.js';
import { runMigrations } from '../src/db/migrate.js';

const dbDriver = process.env.DB_DRIVER ?? 'pg';
if (!['pg', 'neon'].includes(dbDriver)) throw new Error('Invalid configuration: DB_DRIVER');
if (!process.env.DATABASE_URL) throw new Error('Invalid configuration: DATABASE_URL');
const db = await createDatabase({ dbDriver, databaseUrl: process.env.DATABASE_URL });
try {
  const logger = { info() {}, warn: (fields, message) => console.warn(`${message} (${fields.migrations.join(', ')})`) };
  const applied = await runMigrations(db, { logger });
  console.info(applied.length ? `Applied ${applied.join(', ')}` : 'No pending migrations');
} finally {
  await db.close();
}
