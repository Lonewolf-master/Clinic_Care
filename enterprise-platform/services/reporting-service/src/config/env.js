import { URL } from 'node:url';

const REQUIRED = [
  'DATABASE_URL',
  'JWT_JWKS_URL',
  'JWT_ISSUER',
  'JWT_AUDIENCE',
  'JWT_ROLE_CLAIM',
  'CLINIC_TIME_ZONE',
];

export function loadConfig(env = process.env) {
  const missing = REQUIRED.filter((key) => !env[key]?.trim());
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  let databaseUrl;
  try {
    databaseUrl = new URL(env.DATABASE_URL);
  } catch {
    throw new Error('DATABASE_URL must be a PostgreSQL connection URL');
  }
  if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol) || !databaseUrl.hostname || databaseUrl.pathname.length < 2) {
    throw new Error('DATABASE_URL must use PostgreSQL');
  }
  const sslMode = databaseUrl.searchParams.get('sslmode');
  if (env.NODE_ENV === 'production' && !['require', 'verify-ca', 'verify-full'].includes(sslMode)) {
    throw new Error('DATABASE_URL must require PostgreSQL TLS using sslmode=require or stronger');
  }

  const port = Number(env.PORT || 3007);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  let jwksUrl;
  try {
    jwksUrl = new URL(env.JWT_JWKS_URL);
  } catch {
    throw new Error('JWT_JWKS_URL must be a valid URL');
  }
  if (jwksUrl.protocol !== 'https:' && !(jwksUrl.protocol === 'http:' && ['localhost', '127.0.0.1', 'identity-service'].includes(jwksUrl.hostname))) {
    throw new Error('JWT_JWKS_URL must use HTTPS except for localhost development');
  }

  try {
    new Intl.DateTimeFormat('en', { timeZone: env.CLINIC_TIME_ZONE });
  } catch {
    throw new Error('CLINIC_TIME_ZONE must be a valid IANA timezone');
  }

  const docsEnabled = env.API_DOCS_ENABLED
    ? env.API_DOCS_ENABLED.toLowerCase() === 'true'
    : env.NODE_ENV !== 'production';
  if (env.API_DOCS_ENABLED && !['true', 'false'].includes(env.API_DOCS_ENABLED.toLowerCase())) {
    throw new Error('API_DOCS_ENABLED must be true or false');
  }
  if (env.NODE_ENV === 'production' && docsEnabled) {
    throw new Error('API_DOCS_ENABLED must be false in production');
  }
  const clinicName = env.CLINIC_NAME?.trim() || 'Santé Plus Polyclinic Bamenda';
  // eslint-disable-next-line no-control-regex -- reject control characters in configuration.
  if (clinicName.length > 120 || /[\u0000-\u001f\u007f]/.test(clinicName)) {
    throw new Error('CLINIC_NAME must be at most 120 printable characters');
  }

  return Object.freeze({
    nodeEnv: env.NODE_ENV || 'development',
    port,
    databaseUrl: databaseUrl.href,
    jwksUrl: jwksUrl.href,
    jwtIssuer: env.JWT_ISSUER.trim(),
    jwtAudience: env.JWT_AUDIENCE.trim(),
    jwtRoleClaim: env.JWT_ROLE_CLAIM.trim(),
    clinicTimeZone: env.CLINIC_TIME_ZONE.trim(),
    clinicName,
    apiDocsEnabled: docsEnabled,
  });
}
