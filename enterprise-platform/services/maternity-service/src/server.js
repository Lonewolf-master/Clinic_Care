import 'dotenv/config';
import { createApp } from './app.js';
import { createTokenVerifier } from './authenticate.js';
import { PatientClient } from './clients/patient-client.js';
import { loadConfig } from './config.js';
import { createPool } from './db/pool.js';
import { createMaternityModel } from './models/maternity.model.js';
import { createMaternityService } from './services/maternity.service.js';
import { HttpEventBus } from './events/event-bus.js';
import { OutboxDispatcher } from './events/outbox.js';
import { createLogger } from './logger.js';

const config = loadConfig();
const logger = createLogger(config);
const pool = createPool(config);
const models = createMaternityModel(pool);
const eventBus = new HttpEventBus({ url: config.eventBusUrl, token: config.eventBusToken });
const outbox = new OutboxDispatcher({ pool, eventBus, logger, ...config.outbox });
const patientClient = new PatientClient({ baseUrl: config.patientServiceUrl });
const service = createMaternityService({
  models, patientClient, config, wakeOutbox: () => outbox.wake(),
});
const app = createApp({
  config, models, service, verifyToken: createTokenVerifier(config), logger,
});
const server = app.listen(config.port, () => {
  outbox.start();
  logger.info({ port: config.port }, 'Maternity Service started');
});

let closing = false;
async function shutdown(signal) {
  if (closing) return;
  closing = true;
  logger.info({ signal }, 'Maternity Service shutting down');
  server.close(async () => {
    try {
      await outbox.stop();
      await pool.end();
      process.exitCode = 0;
    } catch {
      process.exitCode = 1;
    }
  });
  setTimeout(() => {
    logger.error({ signal }, 'Maternity Service shutdown timed out');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
