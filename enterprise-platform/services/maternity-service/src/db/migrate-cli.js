import 'dotenv/config';
import { createPool } from './pool.js';
import { migrate } from './migrate.js';

// Deployment step (npm run migrate; the maternity-service-migrate compose job): needs only DATABASE_URL,
// not the service's auth or event settings.
if (!process.env.DATABASE_URL) throw new Error('Invalid configuration: DATABASE_URL');
const pool = createPool({ databaseUrl: process.env.DATABASE_URL });
try {
  const applied = await migrate(pool, { log: (message) => console.info(message) });
  if (!applied.length) console.info('No pending migrations');
} finally {
  await pool.end();
}
