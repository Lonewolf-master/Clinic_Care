// WHAT: Builds a fully injected Express app with in-memory dependencies.
// COVERS: database-free API, security, and view tests
// USES: application factories and memory adapters
import { createApp } from '../../src/app.js';
import { createMemoryModels } from '../../src/models/memory/memory-models.js';
import { createMemoryPhotoStorage } from '../../src/adapters/photo-storage.memory.js';
import { createMemoryNotificationSender } from '../../src/adapters/notification-sender.memory.js';
import { createPatientService } from '../../src/services/patient.service.js';
import { createOfflineRegistrationService } from '../../src/services/offlineRegistration.service.js';
import { createHistoryService } from '../../src/services/history.service.js';
import { createPatientPortalService } from '../../src/services/patientPortal.service.js';
import { createTokenService } from '../../src/lib/tokens.js';
import { hashPassword } from '../../src/lib/password.js';
import { createLogger } from '../../src/lib/logger.js';

export async function buildTestApp(options = {}) {
  const config = {
    nodeEnv: 'test', port: 8002, dbDriver: 'pg', databaseUrl: '',
    staffJwtSecret: 'staff-secret-with-more-than-thirty-two-bytes', patientJwtSecret: 'patient-secret-with-more-than-thirty-two-bytes',
    otpHmacSecret: 'otp-secret-with-more-than-thirty-two-bytes',
    staffJwtAudience: 'cliniccare-staff-portal', patientJwtAudience: 'cliniccare-patient-portal',
    staffApiAudience: 'cliniccare-staff-apis',
    patientAccessTokenTtlSeconds: 900, patientRefreshTokenTtlDays: 7, bcryptCost: 4,
    otpTtlSeconds: 300, otpMaxAttempts: 5, otpResendCooldownSeconds: 60,
    allowedOrigins: ['http://localhost:8002'], staffLoginUrl: '/auth/login', trustProxy: false,
    dobMaxAgeYears: 150, searchMaxPageSize: 100, photoStorageDir: './data/photos',
    defaultLanguage: 'en', clinicTimezone: 'Africa/Douala', outboxPollMs: 1000, outboxMaxAttempts: 5,
    ...options.config
  };
  let now = new Date('2026-12-03T12:00:00Z');
  const clock = { now: () => new Date(now), set: (value) => { now = new Date(value); } };
  const models = options.models ?? createMemoryModels(options.memoryOptions);
  const logger = options.logger ?? createLogger({ level: 'silent' });
  const tokens = createTokenService(config);
  const patientService = createPatientService({ models, config, clock, logger });
  const offlineService = createOfflineRegistrationService({ patientService, models, clock });
  const historyProvider = options.historyProvider ?? { async getHistory() { return []; } };
  const historyService = createHistoryService({ historyProvider, patientService });
  const photoStorage = options.photoStorage ?? createMemoryPhotoStorage();
  const notifications = options.notifications ?? createMemoryNotificationSender();
  const portalService = createPatientPortalService({
    models, patientService, tokens, config, notifications, clock,
    dummyPasswordHash: await hashPassword('ClinicCare-dummy-password-42', 4)
  });
  const deps = {
    config, models, tokens, patientService, offlineService, historyService, photoStorage, notifications, portalService, logger, clock,
    identityTokenValidator: options.identityTokenValidator,
    readinessCheck: options.readinessCheck ?? (async () => {})
  };
  return { app: createApp(deps), deps };
}
