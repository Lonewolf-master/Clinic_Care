import { createApp } from './app.js';
import { createTokenVerifier } from './auth/authenticate.js';
import { loadConfig } from './config.js';
import { migrate } from './db/migrate.js';
import { createPool } from './db/pool.js';
import { createLabCatalogueClient } from './clients/lab-catalogue-client.js';
import { createPatientClient } from './clients/patient-client.js';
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

const patients = createPatientClient({ patientSvcUrl: config.clients.patientSvcUrl, timeoutMs: config.clients.timeoutMs });
if (!patients.enabled) logger.warn('PATIENT_SVC_URL is not set: encounters are created without checking that the patient is active (SRS-BRL-02, OD-CLN-006)');
const labCatalogue = createLabCatalogueClient({ laboratorySvcUrl: config.clients.laboratorySvcUrl, timeoutMs: config.clients.timeoutMs });
if (!labCatalogue.enabled) logger.warn('LABORATORY_SVC_URL is not set: lab request tests are not checked against the laboratory catalogue');
const app = createApp({ config, pool, verifyToken: createTokenVerifier(config.auth), logger, outbox, patients, labCatalogue });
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
