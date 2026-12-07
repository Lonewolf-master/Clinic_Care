import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPool } from '../config/pool.js';
import { databaseTlsFor } from '../config/env.js';
import { migrate } from './migrate.js';

// One-shot deployment step (docker-compose: reporting-service-migrate). Needs only DATABASE_URL, plus
// DATABASE_TLS_DISABLED_HOST for the local compose database; the same TLS rules as the service apply.
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}
let pool;
try {
  const tls = databaseTlsFor(new URL(databaseUrl), process.env);
  pool = createPool(databaseUrl, { tls });
  const directory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');
  await migrate(pool, directory);
} catch (error) {
  console.error(`Reporting migration failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await pool?.end();
}
