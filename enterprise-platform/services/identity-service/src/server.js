import { createApp } from './app.js';
import { createKeyStore } from './auth/tokens.js';
import { loadConfig } from './config.js';
import { migrate } from './db/migrate.js';
import { createPool } from './db/pool.js';
import { createLogger } from './logger.js';
import { ensureBootstrapAdmin } from './users/bootstrap.js';

const config = loadConfig();
const logger = createLogger({ env: config.nodeEnv, level: config.logLevel });
const pool = createPool(config);

if (config.runMigrations) {
  await migrate(pool, { dbSchema: config.dbSchema, log: (m) => logger.info(m, { component: 'migrate' }) });
}
const keys = await createKeyStore(config.jwt, { nodeEnv: config.nodeEnv, logger });
await ensureBootstrapAdmin({ pool, config, logger });

const app = createApp({ config, pool, keys, logger });
const server = app.listen(config.port, () => {
  logger.info('listening', { port: config.port, dbSchema: config.dbSchema, jwtAlg: keys.alg, kid: keys.kid, apiDocs: config.apiDocsEnabled });
});

function shutdown(signal) {
  logger.info('shutting down', { signal });
  server.close(() => pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
