const SCHEMA_NAME = /^[a-z_][a-z0-9_]*$/;

function int(value, fallback) {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
}

export function loadConfig(env = process.env) {
  const dbSchema = env.DB_SCHEMA || 'appointment_svc';
  if (!SCHEMA_NAME.test(dbSchema)) {
    throw new Error(`DB_SCHEMA "${dbSchema}" is not a valid lowercase identifier`);
  }

  return {
    port: int(env.PORT, 3001),
    nodeEnv: env.NODE_ENV || 'development',
    apiPrefix: env.API_PREFIX ?? '/api',
    clinicTz: env.CLINIC_TZ || 'Africa/Douala',
    databaseUrl: env.DATABASE_URL || 'postgres://clinic:clinic@localhost:5433/clinic_care',
    dbSchema,
    runMigrations: env.RUN_MIGRATIONS !== 'false',
    jwtSecret: env.JWT_SECRET || '',
    jwksUrl: env.JWKS_URL || '',
    services: {
      patient: env.PATIENT_SVC_URL || '',
      identity: env.IDENTITY_SVC_URL || '',
      clinical: env.CLINICAL_SVC_URL || '',
      notification: env.NOTIFICATION_SVC_URL || '',
      reporting: env.REPORTING_SVC_URL || '',
    },
    eventBusMode: env.EVENT_BUS_MODE === 'async' ? 'async' : 'http',
    // Outbox delivery tuning (SRS-INT-25..29). Retry count/backoff are operational settings,
    // not approved targets — defaults are conservative and documented in configuration.md.
    outbox: {
      intervalMs: int(env.OUTBOX_POLL_INTERVAL_MS, 1000),
      maxAttempts: int(env.OUTBOX_MAX_ATTEMPTS, 8),
      baseDelayMs: int(env.OUTBOX_BASE_DELAY_MS, 1000),
      maxDelayMs: int(env.OUTBOX_MAX_DELAY_MS, 300_000),
    },
    // Shared secret sibling services send on POST /internal/events (OD-08 HTTP mode)
    internalToken: env.INTERNAL_EVENT_TOKEN || '',
    // Clinic details allowed in SMS payloads (BR-APT-08)
    clinic: {
      name: env.CLINIC_NAME || 'Santé Plus Polyclinic',
      phone: env.CLINIC_PHONE || '',
    },
  };
}
