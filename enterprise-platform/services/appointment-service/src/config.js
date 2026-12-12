const SCHEMA_NAME = /^[a-z_][a-z0-9_]*$/;

function int(value, fallback) {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
}

function oneOf(name, value, allowed, fallback, blocked = {}) {
  if (value === undefined || value === '') return fallback;
  if (blocked[value]) throw new Error(`${name}=${value} is not available: ${blocked[value]}`);
  if (!allowed.includes(value)) throw new Error(`${name} must be one of ${allowed.join(', ')} (got "${value}")`);
  return value;
}

function bool(name, value, fallback) {
  if (value === undefined || value === '') return fallback;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`${name} must be true or false (got "${value}")`);
}

function nonNegativeInt(name, value, fallback) {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a whole number ≥ 0 (got "${value}")`);
  return n;
}

/**
 * Policy switches for unresolved product decisions (configuration.md §2,
 * open-decisions.md §2). Defaults are the documented safe baselines. Values
 * that would need an unapproved design (departments, QueueEntry-only walk-ins,
 * offline queue numbering) are refused at startup rather than guessed at.
 */
export function loadPolicies(env = process.env) {
  if (bool('WALKIN_CREATE_APPOINTMENT', env.WALKIN_CREATE_APPOINTMENT, true) !== true) {
    throw new Error('WALKIN_CREATE_APPOINTMENT=false is not available: QueueEntry-only walk-ins await OD-M2-05');
  }
  if (bool('OFFLINE_QUEUE_WRITES_ENABLED', env.OFFLINE_QUEUE_WRITES_ENABLED, false) !== false) {
    throw new Error('OFFLINE_QUEUE_WRITES_ENABLED=true is not available: offline queue numbering awaits OD-M2-08');
  }
  return {
    // OD-M2-01: WARN = 409 unless the caller confirms; BLOCK = always 409.
    duplicateSameDayMode: oneOf('DUPLICATE_SAME_DAY_MODE', env.DUPLICATE_SAME_DAY_MODE, ['WARN', 'BLOCK'], 'WARN'),
    // OD-M2-03: ticket numbering scope.
    queueNumberScope: oneOf('QUEUE_NUMBER_SCOPE', env.QUEUE_NUMBER_SCOPE, ['PER_DOCTOR', 'CLINIC_WIDE'], 'PER_DOCTOR', {
      PER_DEPARTMENT: 'departments are not defined yet (OD-M2-04)',
    }),
    // OD-M2-06: WAITING → CALLED → IN_PROGRESS instead of WAITING → IN_PROGRESS.
    queueTwoStepCall: bool('QUEUE_TWO_STEP_CALL', env.QUEUE_TWO_STEP_CALL, false),
    // OD-M2-12
    noShowGraceMinutes: nonNegativeInt('NOSHOW_GRACE_MINUTES', env.NOSHOW_GRACE_MINUTES, 0),
    // OD-M2-09: events only — the Notification Service decides whether an SMS goes out.
    enableReminder24h: bool('ENABLE_REMINDER_24H', env.ENABLE_REMINDER_24H, true),
    enableQueueCalledSms: bool('ENABLE_QUEUE_CALLED_SMS', env.ENABLE_QUEUE_CALLED_SMS, false),
  };
}

export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const eventBusMode = oneOf(
    'EVENT_BUS_MODE',
    env.APPOINTMENT_EVENT_BUS_MODE ?? env.EVENT_BUS_MODE,
    ['http'],
    'http',
    { async: 'the broker transport is deferred under OD-08; use the approved HTTP outbox' },
  );
  const dbSchema = env.DB_SCHEMA || 'appointment_svc';
  if (!SCHEMA_NAME.test(dbSchema)) {
    throw new Error(`DB_SCHEMA "${dbSchema}" is not a valid lowercase identifier`);
  }

  const services = {
    patient: env.PATIENT_SVC_URL || '',
    identity: env.IDENTITY_SVC_URL || '',
    clinical: env.CLINICAL_SVC_URL || '',
    notification: env.APPOINTMENT_NOTIFICATION_SVC_URL ?? env.NOTIFICATION_SVC_URL ?? '',
    reporting: env.REPORTING_SVC_URL || '',
  };
  const internalServiceToken = env.INTERNAL_SERVICE_TOKEN || '';
  if (nodeEnv === 'production' && services.notification && Buffer.byteLength(internalServiceToken) < 32) {
    throw new Error('INTERNAL_SERVICE_TOKEN must be at least 32 bytes when notification event delivery is configured');
  }

  return {
    port: int(env.PORT, 3001),
    nodeEnv,
    logLevel: oneOf('LOG_LEVEL', env.LOG_LEVEL, ['debug', 'info', 'warn', 'error'], 'info'),
    // AGENTS.md §7.3: on by default except in production.
    apiDocsEnabled: bool('API_DOCS_ENABLED', env.API_DOCS_ENABLED, (env.NODE_ENV || 'development') !== 'production'),
    apiPrefix: env.API_PREFIX ?? '/api',
    clinicTz: env.CLINIC_TZ || 'Africa/Douala',
    databaseUrl: env.DATABASE_URL || 'postgres://clinic:clinic@localhost:5433/clinic_care',
    dbSchema,
    runMigrations: env.RUN_MIGRATIONS !== 'false',
    jwtSecret: env.JWT_SECRET || '',
    jwksUrl: env.JWKS_URL || '',
    identityJwtPublicKey: env.IDENTITY_JWT_PUBLIC_KEY?.replace(/\\n/g, '\n') || '',
    staffApiAudience: env.STAFF_API_AUDIENCE || 'cliniccare-staff-apis',
    // Expected `iss` of access tokens; identity-svc issues "identity-svc". Empty = not checked.
    jwtIssuer: env.JWT_ISSUER || '',
    // identity-svc INTERNAL_SERVICE_TOKEN, sent as X-Internal-Token on GET /api/v1/users/{id}.
    identityInternalToken: env.IDENTITY_INTERNAL_TOKEN || '',
    services,
    eventBusMode,
    policies: loadPolicies(env),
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
    // Shared service credential used for outbound internal event requests.
    internalServiceToken,
    // Clinic details allowed in SMS payloads (BR-APT-08)
    clinic: {
      name: env.CLINIC_NAME || 'Santé Plus Polyclinic',
      phone: env.CLINIC_PHONE || '',
    },
  };
}
