// WHAT: Loads production adapters, builds the app, and handles graceful shutdown.
// COVERS: production service lifecycle on port 8002
// USES: configuration, database, models, services, and event publisher
import { readConfig } from './config/env.js';
import { createDatabase } from './config/database.js';
import { createModels } from './models/index.js';
import { createApp } from './app.js';
import { createTokenService } from './lib/tokens.js';
import { logger } from './lib/logger.js';
import { systemClock } from './lib/clock.js';
import { createPatientService } from './services/patient.service.js';
import { createOfflineRegistrationService } from './services/offlineRegistration.service.js';
import { createHistoryService } from './services/history.service.js';
import { createPatientPortalService } from './services/patientPortal.service.js';
import { createOutboxPublisher } from './events/outbox-publisher.js';
import { createHttpEventBus } from './events/event-bus.http.js';
import { historyProvider } from './adapters/history-provider.unavailable.js';
import { createDiskPhotoStorage } from './adapters/photo-storage.disk.js';
import { createDegradedNotificationSender } from './adapters/notification-sender.degraded.js';
import { createIdentityTokenValidator } from './adapters/identity-token-validator.js';
import { hashPassword } from './lib/password.js';

const config = readConfig();
const identityTokenValidator = config.identityJwtPublicKey && config.identityServiceUrl && config.internalServiceToken
  ? createIdentityTokenValidator(config)
  : undefined;
const database = await createDatabase(config);
const models = createModels(database);
const tokens = createTokenService(config);
const patientService = createPatientService({ models, config, clock: systemClock, logger });
const offlineService = createOfflineRegistrationService({ patientService, models, clock: systemClock });
const historyService = createHistoryService({ historyProvider, patientService });
const notifications = createDegradedNotificationSender({ logger });
const portalService = createPatientPortalService({
  models, patientService, tokens, config, notifications, clock: systemClock,
  dummyPasswordHash: await hashPassword('ClinicCare-dummy-password-42', Math.max(4, config.bcryptCost))
});
const eventBus = createHttpEventBus({ internalServiceToken: config.internalServiceToken, logger });
const outbox = createOutboxPublisher({ outboxEvent: models.outboxEvent, eventPublisher: eventBus, config, logger });
const photoStorage = createDiskPhotoStorage(config.photoStorageDir);
const app = createApp({
  config, models, tokens, patientService, offlineService, historyService, portalService,
  photoStorage, logger, identityTokenValidator,
  readinessCheck: () => database.query('SELECT 1')
});
const server = app.listen(config.port, () => {
  outbox.start();
  logger.info({ port: config.port }, 'PatientService started');
});

async function shutdown() {
  outbox.stop();
  server.close(async () => { await database.close(); process.exit(0); });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
