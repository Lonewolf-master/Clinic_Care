import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { parse } from 'yaml';
import { createAuthMiddleware } from './middlewares/auth.middleware.js';
import { loadConfig } from './config/env.js';
import { createPool } from './config/database.js';
import { BillingRepository } from './repositories/billing.repository.js';
import { BillingService } from './services/billing.service.js';
import { createApp } from './app.js';

const currentDir = dirname(fileURLToPath(import.meta.url));

async function loadOpenApiSpec() {
  const source = await readFile(resolve(currentDir, '../openapi/openapi.yaml'), 'utf8');
  return parse(source);
}

async function main() {
  const config = loadConfig();
  const pool = createPool(config);
  const repository = new BillingRepository(pool, { clinicTimeZone: config.clinicTimeZone });
  const billingService = new BillingService(repository);
  const openApiSpec = await loadOpenApiSpec();
  const app = createApp({
    config,
    repository,
    billingService,
    openApiSpec,
    authenticate: createAuthMiddleware(config),
  });
  const server = createServer(app);

  pool.on('error', (error) => {
    console.error(JSON.stringify({
      level: 'error',
      service: 'billing-service',
      message: 'Unexpected idle database client error.',
      errorCode: error?.code || 'UNCLASSIFIED',
    }));
  });

  await new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(config.port, '0.0.0.0', resolveListen);
  });
  console.log(JSON.stringify({
    level: 'info',
    service: 'billing-service',
    message: 'Billing Service listening.',
    port: config.port,
    environment: config.nodeEnv,
  }));

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(JSON.stringify({
      level: 'info',
      service: 'billing-service',
      message: 'Graceful shutdown started.',
      signal,
    }));
    await new Promise((resolveClose, rejectClose) => {
      server.close((error) => (error ? rejectClose(error) : resolveClose()));
    });
    await pool.end();
  };

  process.once('SIGINT', () => shutdown('SIGINT').then(() => process.exit(0)).catch(() => process.exit(1)));
  process.once('SIGTERM', () => shutdown('SIGTERM').then(() => process.exit(0)).catch(() => process.exit(1)));
}

main().catch((error) => {
  console.error(JSON.stringify({
    level: 'error',
    service: 'billing-service',
    message: 'Billing Service failed to start.',
    errorCode: error?.code || 'CONFIG_OR_STARTUP_ERROR',
  }));
  process.exitCode = 1;
});
