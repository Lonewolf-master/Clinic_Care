import { createApp } from './app.js';
import { createTokenVerifier } from './auth/authenticate.js';
import { IdentityClient } from './clients/identity-client.js';
import { PatientClient } from './clients/patient-client.js';
import { loadConfig } from './config.js';
import { migrate } from './db/migrate.js';
import { createPool } from './db/pool.js';
import { createEventBus } from './events/event-bus.js';
import { OutboxDispatcher } from './events/outbox.js';
import { QueueHub } from './queue/realtime.js';
import { routes } from './routes/index.js';

const config = loadConfig();
const pool = createPool(config);

if (config.runMigrations) {
  await migrate(pool, { dbSchema: config.dbSchema, log: (m) => console.log(`[migrate] ${m}`) });
}

const outbox = new OutboxDispatcher({ pool, eventBus: createEventBus(config), ...config.outbox });
outbox.start();

const app = createApp({
  config,
  pool,
  verifyToken: createTokenVerifier(config),
  patientClient: new PatientClient({ baseUrl: config.services.patient }),
  identityClient: new IdentityClient({ baseUrl: config.services.identity }),
  outbox,
  queueHub: new QueueHub(),
  routes,
});

const server = app.listen(config.port, () => {
  console.log(`appointment-svc listening on :${config.port} (schema ${config.dbSchema}, prefix ${config.apiPrefix})`);
});

function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  // Stop taking requests, let the outbox finish its current batch, then close the pool.
  server.close(() => outbox.stop().then(() => pool.end()).finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
