import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPool } from '../config/pool.js';
import { databaseTlsFor } from '../config/env.js';
import { migrate } from './migrate.js';

// One-shot deployment step (docker-compose: reporting-service-migrate). Needs only DATABASE_URL, plus
// DATABASE_TLS_DISABLED_HOST for the local compose database; the same TLS rules as the service apply.
//
// It migrates by itself only the disposable local database named by REPORTING_AUTO_MIGRATE_HOST (docker-compose sets
// it to its own `postgres` service; it is deliberately separate from the TLS exemption). Any other database (Neon, a
// shared server) is migrated only as the reviewed deployment step, signalled by REPORTING_MIGRATIONS_APPROVED=true;
// without it the job changes nothing and exits successfully, so pointing REPORTING_DATABASE_URL elsewhere never runs
// DDL implicitly or blocks start-up on missing privileges.
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}
const url = new URL(databaseUrl);
const localHost = process.env.REPORTING_AUTO_MIGRATE_HOST?.trim();
if ((!localHost || url.hostname !== localHost) && process.env.REPORTING_MIGRATIONS_APPROVED !== 'true') {
  console.info(`Skipped reporting migrations: ${url.hostname} is not the local compose database; apply them through the reviewed step (REPORTING_MIGRATIONS_APPROVED=true)`);
  process.exit(0);
}
let pool;
try {
  const tls = databaseTlsFor(url, process.env);
  pool = createPool(databaseUrl, { tls });
  const directory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');
  await migrate(pool, directory);
} catch (error) {
  console.error(`Reporting migration failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await pool?.end();
}
