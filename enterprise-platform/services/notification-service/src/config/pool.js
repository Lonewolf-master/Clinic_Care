import pg from 'pg';

const { Pool } = pg;

export function createPool(databaseUrl) {
  const parsed = new URL(databaseUrl);
  return new Pool({
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : undefined,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: decodeURIComponent(parsed.pathname.slice(1)),
    ssl: { rejectUnauthorized: true },
    max: 10,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
    application_name: 'cliniccare-notification-service',
  });
}
