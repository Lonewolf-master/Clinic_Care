const SCHEMA_NAME = /^[a-z_][a-z0-9_]*$/;

function bool(name, value, fallback) {
  if (value === undefined || value === '') return fallback;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`${name} must be true or false (got "${value}")`);
}

function intAtLeast(name, value, fallback, min) {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min) throw new Error(`${name} must be a whole number ≥ ${min} (got "${value}")`);
  return n;
}

/**
 * All settings come from the environment (configuration.md). Invalid values stop the service
 * at startup (AGENTS.md §13.3).
 */
export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const dbSchema = env.DB_SCHEMA || 'pharmacy_svc';
  if (!SCHEMA_NAME.test(dbSchema)) throw new Error(`DB_SCHEMA "${dbSchema}" is not a valid lowercase identifier`);

  const jwksUrl = env.JWKS_URL || '';
  const jwtSecret = env.JWT_SECRET || '';
  if (!jwksUrl && !jwtSecret) throw new Error('Set JWKS_URL (identity-svc /api/v1/auth/jwks) or, for local tests only, JWT_SECRET');
  if (nodeEnv === 'production' && !jwksUrl) throw new Error('JWKS_URL is required when NODE_ENV=production (tokens come from identity-svc)');

  const internalToken = env.INTERNAL_SERVICE_TOKEN || '';
  if (internalToken && Buffer.byteLength(internalToken) < 32) throw new Error('INTERNAL_SERVICE_TOKEN must be at least 32 bytes');

  return {
    port: intAtLeast('PORT', env.PORT, 3005, 1),
    nodeEnv,
    logLevel: ['debug', 'info', 'warn', 'error'].includes(env.LOG_LEVEL) ? env.LOG_LEVEL : 'info',
    apiDocsEnabled: bool('API_DOCS_ENABLED', env.API_DOCS_ENABLED, nodeEnv !== 'production'),
    trustProxy: env.TRUST_PROXY || 'loopback, linklocal, uniquelocal',
    databaseUrl: env.DATABASE_URL || 'postgres://clinic:clinic@localhost:5433/clinic_care',
    dbSchema,
    runMigrations: env.RUN_MIGRATIONS !== 'false',
    auth: {
      jwksUrl,
      jwtSecret,
      // identity-svc signs with iss = "identity-svc"; empty = not checked.
      issuer: env.JWT_ISSUER || '',
    },
    // Shared secret for /api/v1/internal/* (X-Internal-Token), e.g. prescription.created.v1 delivery.
    internalToken,
    // Outbox delivery (events/dispatcher.js). Empty URL = that event type is parked as UNROUTED.
    events: {
      dispatcherEnabled: bool('OUTBOX_DISPATCHER_ENABLED', env.OUTBOX_DISPATCHER_ENABLED, true),
      intervalMs: intAtLeast('OUTBOX_POLL_INTERVAL_MS', env.OUTBOX_POLL_INTERVAL_MS, 1000, 100),
      maxAttempts: intAtLeast('OUTBOX_MAX_ATTEMPTS', env.OUTBOX_MAX_ATTEMPTS, 8, 1),
      identitySvcUrl: env.IDENTITY_SVC_URL || '',
      notificationSvcUrl: env.NOTIFICATION_SVC_URL || '',
      reportingSvcUrl: env.REPORTING_SVC_URL || '',
      internalToken,
    },
  };
}
