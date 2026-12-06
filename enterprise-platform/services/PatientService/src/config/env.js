// WHAT: Reads and validates all service configuration.
// COVERS: secure configuration, OPEN(CLOUD), OPEN(DB-ROLES), OPEN(DEC-PAT-03)
// USES: Node process environment and node:crypto (public-key parsing)
import { createPublicKey } from 'node:crypto';

const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

export function readConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV ?? 'development';
  if (!['development', 'test', 'production'].includes(nodeEnv)) throw new Error('Invalid configuration: NODE_ENV');
  const optionalSecret = (key) => {
    const value = env[key];
    if (!value?.trim()) return undefined; // used byte-for-byte when set: no trimming of a real secret
    if (Buffer.byteLength(value) < 32) throw new Error(`Invalid configuration: ${key}`);
    return value;
  };
  // Staff tokens come from identity-service (RS256). The verification key is either pinned locally
  // (STAFF_JWT_PUBLIC_KEY, identity's public key as PEM) or fetched from identity's JWKS (JWKS_URL).
  const jwtIssuer = env.JWT_ISSUER?.trim();
  if (!jwtIssuer) throw new Error('Invalid configuration: JWT_ISSUER');
  const staffPublicKey = env.STAFF_JWT_PUBLIC_KEY?.trim() ? env.STAFF_JWT_PUBLIC_KEY.trim().replace(/\\n/g, '\n') : undefined;
  if (staffPublicKey) {
    let key;
    try { key = createPublicKey(staffPublicKey); } catch { throw new Error('Invalid configuration: STAFF_JWT_PUBLIC_KEY'); }
    if (key.asymmetricKeyType !== 'rsa') throw new Error('Invalid configuration: STAFF_JWT_PUBLIC_KEY');
  }
  const jwksUrl = staffPublicKey ? undefined : env.JWKS_URL?.trim();
  if (!staffPublicKey) {
    if (!jwksUrl) throw new Error('Invalid configuration: JWKS_URL');
    let url;
    try { url = new URL(jwksUrl); } catch { throw new Error('Invalid configuration: JWKS_URL'); }
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid configuration: JWKS_URL');
    // Plain HTTP lets anyone on the path substitute the signing keys, so it is allowed only to this host,
    // or when the operator explicitly accepts it for an isolated network (JWKS_ALLOW_HTTP=true).
    if (url.protocol === 'http:' && !LOOPBACK_HOSTS.includes(url.hostname) && env.JWKS_ALLOW_HTTP !== 'true') {
      throw new Error('Invalid configuration: JWKS_URL must use https (or pin STAFF_JWT_PUBLIC_KEY, or set JWKS_ALLOW_HTTP=true on an isolated network)');
    }
  }
  // The patient portal (its own HS256 realm and OTPs) is out of scope for now: it is enabled only when
  // both of its secrets are set, and otherwise its pages and endpoints are not mounted.
  const patientSecret = optionalSecret('PATIENT_JWT_SECRET');
  const otpSecret = optionalSecret('OTP_HMAC_SECRET');
  if (Boolean(patientSecret) !== Boolean(otpSecret)) {
    throw new Error('Invalid configuration: PATIENT_JWT_SECRET and OTP_HMAC_SECRET must be set together');
  }
  const integer = (key, fallback, min = 1) => {
    const value = Number(env[key] ?? fallback);
    if (!Number.isInteger(value) || value < min) throw new Error(`Invalid configuration: ${key}`);
    return value;
  };
  const driver = env.DB_DRIVER ?? 'pg';
  const language = env.DEFAULT_LANGUAGE ?? 'en';
  const bcryptCost = integer('BCRYPT_COST', 12, 4);
  if (!['pg', 'neon'].includes(driver)) throw new Error('Invalid configuration: DB_DRIVER');
  if (!['en', 'fr'].includes(language)) throw new Error('Invalid configuration: DEFAULT_LANGUAGE');
  try { new Intl.DateTimeFormat('en', { timeZone: env.CLINIC_TIMEZONE ?? 'Africa/Douala' }); }
  catch { throw new Error('Invalid configuration: CLINIC_TIMEZONE'); }
  if (nodeEnv === 'production' && bcryptCost < 12) throw new Error('Invalid configuration: BCRYPT_COST');
  return {
    nodeEnv, port: integer('PORT', 8002), dbDriver: driver,
    databaseUrl: env.DATABASE_URL ?? 'postgres://cliniccare:cliniccare@localhost:5432/patient_service',
    jwksUrl, staffPublicKey, jwtIssuer, staffJwtAudience: env.STAFF_JWT_AUDIENCE?.trim() || undefined,
    portalEnabled: Boolean(patientSecret), patientJwtSecret: patientSecret, otpHmacSecret: otpSecret,
    patientJwtAudience: env.PATIENT_JWT_AUDIENCE ?? 'cliniccare-patient-portal',
    // Patient tokens keep the issuer the base release gave them (JWT_ISSUER), so replicas of both releases accept
    // each other's portal and reset tokens. PATIENT_JWT_ISSUER overrides it; set it empty for no issuer.
    patientJwtIssuer: env.PATIENT_JWT_ISSUER !== undefined ? (env.PATIENT_JWT_ISSUER.trim() || undefined) : jwtIssuer,
    patientAccessTokenTtlSeconds: integer('PATIENT_ACCESS_TOKEN_TTL_SECONDS', 900),
    patientRefreshTokenTtlDays: integer('PATIENT_REFRESH_TOKEN_TTL_DAYS', 7),
    bcryptCost, otpTtlSeconds: integer('OTP_TTL_SECONDS', 300),
    otpMaxAttempts: integer('OTP_MAX_ATTEMPTS', 5), otpResendCooldownSeconds: integer('OTP_RESEND_COOLDOWN_SECONDS', 60),
    allowedOrigins: (env.ALLOWED_ORIGINS ?? 'http://localhost:8002').split(',').map((item) => item.trim()).filter(Boolean),
    staffLoginUrl: env.STAFF_LOGIN_URL ?? '/auth/login',
    trustProxy: env.TRUST_PROXY ?? '1', dobMaxAgeYears: integer('DOB_MAX_AGE_YEARS', 150),
    searchMaxPageSize: integer('SEARCH_MAX_PAGE_SIZE', 100),
    photoStorageDir: env.PHOTO_STORAGE_DIR ?? './data/photos',
    defaultLanguage: language, clinicTimezone: env.CLINIC_TIMEZONE ?? 'Africa/Douala',
    outboxPollMs: integer('OUTBOX_POLL_MS', 1000), outboxMaxAttempts: integer('OUTBOX_MAX_ATTEMPTS', 5),
    logLevel: env.LOG_LEVEL ?? 'info',
    apiDocsEnabled: (env.API_DOCS_ENABLED ?? 'true') === 'true'
  };
}
