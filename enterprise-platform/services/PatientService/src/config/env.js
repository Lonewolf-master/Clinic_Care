import { createPublicKey } from 'node:crypto';

// WHAT: Reads and validates all service configuration.
// COVERS: secure configuration, OPEN(CLOUD), OPEN(DB-ROLES), OPEN(DEC-PAT-03)
// USES: Node process environment
export function readDatabaseConfig(env = process.env) {
  const dbDriver = env.DB_DRIVER ?? 'pg';
  if (!['pg', 'neon'].includes(dbDriver)) throw new Error('Invalid configuration: DB_DRIVER');
  return {
    dbDriver,
    databaseUrl: env.DATABASE_URL ?? 'postgres://cliniccare:cliniccare@localhost:5432/patient_service'
  };
}

export function readConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV ?? 'development';
  if (!['development', 'test', 'production'].includes(nodeEnv)) throw new Error('Invalid configuration: NODE_ENV');
  const requiredSecret = (key) => {
    const value = env[key];
    if (!value || Buffer.byteLength(value) < 32) throw new Error(`Invalid configuration: ${key}`);
    return value;
  };
  const staffSecret = requiredSecret('STAFF_JWT_SECRET');
  const patientSecret = requiredSecret('PATIENT_JWT_SECRET');
  const otpSecret = requiredSecret('OTP_HMAC_SECRET');
  if (staffSecret === patientSecret) throw new Error('Invalid configuration: JWT secrets must differ');
  const identityJwtPublicKey = (env.JWT_PUBLIC_KEY || env.IDENTITY_JWT_PUBLIC_KEY)?.replace(/\\n/g, '\n') ?? '';
  const jwtIssuer = env.JWT_ISSUER || undefined;
  const identityServiceUrl = env.IDENTITY_SVC_URL ?? '';
  const internalServiceToken = env.INTERNAL_SERVICE_TOKEN ?? '';
  if (identityJwtPublicKey) {
    try { createPublicKey(identityJwtPublicKey); }
    catch { throw new Error('Invalid configuration: IDENTITY_JWT_PUBLIC_KEY'); }
  }
  if (nodeEnv === 'production' && !identityJwtPublicKey) throw new Error('Invalid configuration: IDENTITY_JWT_PUBLIC_KEY');
  if (nodeEnv === 'production' && !jwtIssuer) throw new Error('Invalid configuration: JWT_ISSUER');
  if (nodeEnv === 'production' && !identityServiceUrl) throw new Error('Invalid configuration: IDENTITY_SVC_URL');
  if (nodeEnv === 'production' && Buffer.byteLength(internalServiceToken) < 32) {
    throw new Error('Invalid configuration: INTERNAL_SERVICE_TOKEN');
  }
  const integer = (key, fallback, min = 1) => {
    const value = Number(env[key] ?? fallback);
    if (!Number.isInteger(value) || value < min) throw new Error(`Invalid configuration: ${key}`);
    return value;
  };
  const { dbDriver, databaseUrl } = readDatabaseConfig(env);
  const language = env.DEFAULT_LANGUAGE ?? 'en';
  const bcryptCost = integer('BCRYPT_COST', 12, 4);
  if (!['en', 'fr'].includes(language)) throw new Error('Invalid configuration: DEFAULT_LANGUAGE');
  try { new Intl.DateTimeFormat('en', { timeZone: env.CLINIC_TIMEZONE ?? 'Africa/Douala' }); }
  catch { throw new Error('Invalid configuration: CLINIC_TIMEZONE'); }
  if (nodeEnv === 'production' && bcryptCost < 12) throw new Error('Invalid configuration: BCRYPT_COST');
  return {
    nodeEnv, port: integer('PORT', 8002), dbDriver, databaseUrl,
    staffJwtSecret: staffSecret, patientJwtSecret: patientSecret, otpHmacSecret: otpSecret,
    identityJwtPublicKey: identityJwtPublicKey || undefined,
    identityServiceUrl, internalServiceToken,
    staffApiAudience: env.STAFF_API_AUDIENCE || 'cliniccare-staff-apis',
    staffJwtAudience: env.STAFF_JWT_AUDIENCE ?? 'cliniccare-staff-portal',
    patientJwtAudience: env.PATIENT_JWT_AUDIENCE ?? 'cliniccare-patient-portal',
    jwtIssuer,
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
