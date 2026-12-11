const parseBoolean = (value, name) => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`${name} must be "true" or "false".`);
};

const required = (env, name) => {
  const value = env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
};

export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const databaseUrl = required(env, 'DATABASE_URL');
  const databaseUrlParsed = new URL(databaseUrl);

  if (!['postgres:', 'postgresql:'].includes(databaseUrlParsed.protocol)) {
    throw new Error('DATABASE_URL must use PostgreSQL.');
  }
  const sslMode = databaseUrlParsed.searchParams.get('sslmode');
  // Same escape as reporting-service (DATABASE_TLS_DISABLED_HOST): TLS is required outside local
  // development except for the one named plaintext host (docker-compose's local `postgres`).
  const plaintextHost = env.DATABASE_TLS_DISABLED_HOST?.trim();
  const localPlaintext = !sslMode && Boolean(plaintextHost) && databaseUrlParsed.hostname === plaintextHost;
  if (nodeEnv !== 'development' && sslMode !== 'require' && !localPlaintext) {
    throw new Error('DATABASE_URL must retain sslmode=require outside local development.');
  }

  const docsEnabled = env.API_DOCS_ENABLED === undefined
    ? nodeEnv === 'development'
    : parseBoolean(env.API_DOCS_ENABLED, 'API_DOCS_ENABLED');

  if (nodeEnv === 'production' && docsEnabled) {
    throw new Error('API_DOCS_ENABLED must be false in production.');
  }

  const jwksUrl = new URL(required(env, 'JWT_JWKS_URL'));
  if (!['https:', 'http:'].includes(jwksUrl.protocol)) {
    throw new Error('JWT_JWKS_URL must use HTTP or HTTPS.');
  }
  if (jwksUrl.protocol === 'http:' && !['localhost', '127.0.0.1', '::1', 'identity-service'].includes(jwksUrl.hostname)) {
    throw new Error('JWT_JWKS_URL must use HTTPS outside localhost.');
  }

  const clinicTimeZone = required(env, 'CLINIC_TIME_ZONE');
  try {
    new Intl.DateTimeFormat('en', { timeZone: clinicTimeZone });
  } catch {
    throw new Error('CLINIC_TIME_ZONE must be a valid IANA time zone.');
  }

  const port = Number(env.PORT || 3006);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer from 1 to 65535.');
  }

  return Object.freeze({
    nodeEnv,
    port,
    databaseUrl,
    databaseTls: !localPlaintext,
    jwtJwksUrl: jwksUrl,
    jwtIssuer: required(env, 'JWT_ISSUER'),
    jwtAudience: required(env, 'JWT_AUDIENCE'),
    jwtRoleClaim: required(env, 'JWT_ROLE_CLAIM'),
    clinicTimeZone,
    clinicName: env.CLINIC_NAME?.trim() || 'Santé Plus Polyclinic',
    apiDocsEnabled: docsEnabled,
  });
}
