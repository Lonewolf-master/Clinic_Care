import { createApp } from './app.js';
import { createTokenVerifier } from './auth/authenticate.js';
import { loadConfig } from './config.js';
import { migrate } from './db/migrate.js';
import { createPool } from './db/pool.js';
import { createIdentityClient } from './clients/identity-client.js';
import { OutboxDispatcher, createTransport } from './events/dispatcher.js';
import { createLogger } from './logger.js';

const config = loadConfig();
const logger = createLogger({ env: config.nodeEnv, level: config.logLevel });
const pool = createPool(config);

if (config.runMigrations) {
  await migrate(pool, { dbSchema: config.dbSchema, log: (m) => logger.info(m, { component: 'migrate' }) });
}

const outbox = config.events.dispatcherEnabled
  ? new OutboxDispatcher({ pool, transport: createTransport({ config }), logger, intervalMs: config.events.intervalMs, maxAttempts: config.events.maxAttempts })
  : null;
outbox?.start();

const identity = createIdentityClient({ baseUrl: config.events.identitySvcUrl, internalToken: config.internalToken });
const app = createApp({ config, pool, verifyToken: createTokenVerifier(config.auth), logger, outbox, identity });
const server = app.listen(config.port, () => {
  logger.info('listening', { port: config.port, dbSchema: config.dbSchema, jwks: Boolean(config.auth.jwksUrl), apiDocs: config.apiDocsEnabled });
});

function shutdown(signal) {
  logger.info('shutting down', { signal });
  server.close(() => (outbox?.stop() ?? Promise.resolve()).then(() => pool.end()).finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
