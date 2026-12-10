import pg from 'pg';

const { Pool } = pg;

export function createPool(databaseUrl, { tls = true } = {}) {
  const parsed = new URL(databaseUrl);
  return new Pool({
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : undefined,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: decodeURIComponent(parsed.pathname.slice(1)),
    ssl: tls ? { rejectUnauthorized: true } : false,
    max: 10,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
    application_name: 'cliniccare-notification-service',
  });
}
