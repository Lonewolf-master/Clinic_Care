import { URL } from 'node:url';

const REQUIRED = ['DATABASE_URL', 'JWT_JWKS_URL', 'JWT_ISSUER'];
const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/**
 * The platform (docker-compose, the other services) names these JWKS_URL and CLINIC_TIMEZONE; this service's own
 * names (JWT_JWKS_URL, CLINIC_TIME_ZONE) win when both are set.
 */
function withPlatformNames(env) {
  return {
    ...env,
    JWT_JWKS_URL: env.JWT_JWKS_URL?.trim() || env.JWKS_URL,
    CLINIC_TIME_ZONE: env.CLINIC_TIME_ZONE?.trim() || env.CLINIC_TIMEZONE || 'Africa/Douala',
  };
}

/**
 * DATABASE_TLS_DISABLED_HOST names the one database host allowed without TLS (docker-compose's local `postgres`).
 * Any other host, or a URL that asks for TLS itself, keeps verified TLS: pointing DATABASE_URL at Neon or another
 * external server never inherits the local exception. Shared by the service and the migration job.
 */
export function databaseTlsFor(databaseUrl, env) {
  const sslmode = databaseUrl.searchParams.get('sslmode');
  const tlsRequested = ['require', 'verify-ca', 'verify-full'].includes(sslmode);
  const plaintextHost = env.DATABASE_TLS_DISABLED_HOST?.trim();
  const databaseTls = tlsRequested || !plaintextHost || databaseUrl.hostname !== plaintextHost;
  if (databaseTls && !tlsRequested) {
    throw new Error('DATABASE_URL must require PostgreSQL TLS using sslmode=require or stronger');
  }
  return databaseTls;
}

export function loadConfig(rawEnv = process.env) {
  const env = withPlatformNames(rawEnv);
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
  const databaseTls = databaseTlsFor(databaseUrl, env);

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
  // Plain HTTP lets anyone on the path substitute the signing keys: allowed to this host, or when the operator
  // accepts it explicitly for an isolated network (JWKS_ALLOW_HTTP=true, set by docker-compose for enterprise-net).
  const httpAllowed = LOOPBACK_HOSTS.includes(jwksUrl.hostname) || env.JWKS_ALLOW_HTTP === 'true';
  if (jwksUrl.protocol !== 'https:' && !(jwksUrl.protocol === 'http:' && httpAllowed)) {
    throw new Error('JWT_JWKS_URL must use HTTPS except for localhost development (or JWKS_ALLOW_HTTP=true on an isolated network)');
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
    databaseTls,
    jwksUrl: jwksUrl.href,
    jwtIssuer: env.JWT_ISSUER.trim(),
    // identity-service tokens carry no `aud`: checked only when JWT_AUDIENCE is set.
    jwtAudience: env.JWT_AUDIENCE?.trim() || undefined,
    // identity-service puts the active role in `role` (and all held roles in `roles`).
    jwtRoleClaim: env.JWT_ROLE_CLAIM?.trim() || 'role',
    clinicTimeZone: env.CLINIC_TIME_ZONE.trim(),
    clinicName,
    apiDocsEnabled: docsEnabled,
  });
}
