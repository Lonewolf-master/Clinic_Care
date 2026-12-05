import { parseKey } from './crypto/secret-box.js';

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
 * All settings come from the environment (configuration.md). Invalid values stop the service at
 * startup. CLINICAL_PHI_ENCRYPTION_KEY is mandatory: SOAP notes and other PHI are never stored in clear
 * (security-privacy.md).
 */
export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const dbSchema = env.DB_SCHEMA || 'clinical_svc';
  if (!SCHEMA_NAME.test(dbSchema)) throw new Error(`DB_SCHEMA "${dbSchema}" is not a valid lowercase identifier`);

  const jwksUrl = env.JWKS_URL || '';
  const jwtSecret = env.JWT_SECRET || '';
  if (!jwksUrl && !jwtSecret) throw new Error('Set JWKS_URL (identity-svc /api/v1/auth/jwks) or, for local tests only, JWT_SECRET');
  if (nodeEnv === 'production' && !jwksUrl) throw new Error('JWKS_URL is required when NODE_ENV=production (tokens come from identity-svc)');

  const internalToken = env.INTERNAL_SERVICE_TOKEN || '';
  if (internalToken && Buffer.byteLength(internalToken) < 32) throw new Error('INTERNAL_SERVICE_TOKEN must be at least 32 bytes');

  if (!env.CLINICAL_PHI_ENCRYPTION_KEY) throw new Error('CLINICAL_PHI_ENCRYPTION_KEY is required (32 bytes, hex or base64): PHI is encrypted at rest');
  const phiKey = parseKey(env.CLINICAL_PHI_ENCRYPTION_KEY);

  const url = (name) => {
    const v = env[name] || '';
    if (v) { try { new URL(v); } catch { throw new Error(`${name} must be an absolute URL (got "${v}")`); } }
    return v;
  };

  return {
    port: intAtLeast('PORT', env.PORT, 3003, 1),
    nodeEnv,
    logLevel: ['debug', 'info', 'warn', 'error'].includes(env.LOG_LEVEL) ? env.LOG_LEVEL : 'info',
    apiDocsEnabled: bool('API_DOCS_ENABLED', env.API_DOCS_ENABLED, nodeEnv !== 'production'),
    trustProxy: env.TRUST_PROXY || 'loopback, linklocal, uniquelocal',
    databaseUrl: env.DATABASE_URL || 'postgres://clinic:clinic@localhost:5433/clinic_care',
    dbSchema,
    runMigrations: env.RUN_MIGRATIONS !== 'false',
    auth: { jwksUrl, jwtSecret, issuer: env.JWT_ISSUER || '' },
    internalToken,
    phiKey,
    // SRS-BRL-02 / integrations.md §1: Patient Service lookup forwarding the caller's bearer token.
    // Empty URL = check skipped (warned at startup); see OD-CLN-006.
    clients: {
      patientSvcUrl: url('PATIENT_SVC_URL'),
      // FR-CLN-06: lab test lookup (GET /api/v1/test-catalogue/{id}); empty = testName taken from the request.
      laboratorySvcUrl: url('LABORATORY_SVC_URL'),
      timeoutMs: intAtLeast('CLIENT_TIMEOUT_MS', env.CLIENT_TIMEOUT_MS, 3000, 100),
    },
    events: {
      dispatcherEnabled: bool('OUTBOX_DISPATCHER_ENABLED', env.OUTBOX_DISPATCHER_ENABLED, true),
      intervalMs: intAtLeast('OUTBOX_POLL_INTERVAL_MS', env.OUTBOX_POLL_INTERVAL_MS, 1000, 100),
      maxAttempts: intAtLeast('OUTBOX_MAX_ATTEMPTS', env.OUTBOX_MAX_ATTEMPTS, 8, 1),
      identitySvcUrl: env.IDENTITY_SVC_URL || '',
      pharmacySvcUrl: url('PHARMACY_SVC_URL'),
      laboratorySvcUrl: url('LABORATORY_SVC_URL'),
      internalToken,
    },
  };
}
