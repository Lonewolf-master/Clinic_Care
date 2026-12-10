import { URL } from 'node:url';

const REQUIRED = ['DATABASE_URL', 'JWT_JWKS_URL', 'JWT_ISSUER', 'JWT_AUDIENCE', 'JWT_ROLE_CLAIM'];

function readBoolean(value, name, defaultValue) {
  if (value === undefined || value === '') return defaultValue;
  if (!['true', 'false'].includes(value.toLowerCase())) {
    throw new Error(`${name} must be true or false`);
  }
  return value.toLowerCase() === 'true';
}

function readInteger(value, name, fallback, min, max) {
  const parsed = Number(value || fallback);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return parsed;
}

function parseUrl(value, name, { protocols, allowLocalHttp = false } = {}) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be a valid URL`);
  }
  const localHttp = allowLocalHttp && url.protocol === 'http:'
    && ['localhost', '127.0.0.1', '::1', 'identity-service'].includes(url.hostname);
  if (!protocols.includes(url.protocol) && !localHttp) {
    throw new Error(`${name} must use ${protocols.join(' or ')}`);
  }
  return url;
}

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
  if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol)
    || !databaseUrl.hostname || databaseUrl.pathname.length < 2) {
    throw new Error('DATABASE_URL must use PostgreSQL');
  }
  // Same rule as reporting-service (databaseTlsFor in its config/env.js): TLS is mandatory unless
  // the URL targets exactly the named plaintext host (DATABASE_TLS_DISABLED_HOST = docker-compose's
  // local `postgres`), which is the one database allowed without TLS.
  const tlsRequested = ['require', 'verify-ca', 'verify-full'].includes(databaseUrl.searchParams.get('sslmode'));
  const plaintextHost = env.DATABASE_TLS_DISABLED_HOST?.trim();
  const databaseTls = tlsRequested || !plaintextHost || databaseUrl.hostname !== plaintextHost;
  if (databaseTls && !tlsRequested) {
    throw new Error('DATABASE_URL must require PostgreSQL TLS using sslmode=require or stronger');
  }

  const port = readInteger(env.PORT, 'PORT', 3008, 1, 65535);
  const jwksUrl = parseUrl(env.JWT_JWKS_URL, 'JWT_JWKS_URL', {
    protocols: ['https:'],
    allowLocalHttp: true,
  });
  const apiDocsEnabled = readBoolean(
    env.API_DOCS_ENABLED,
    'API_DOCS_ENABLED',
    env.NODE_ENV !== 'production',
  );
  if (env.NODE_ENV === 'production' && apiDocsEnabled) {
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
    jwtAudience: env.JWT_AUDIENCE.trim(),
    jwtRoleClaim: env.JWT_ROLE_CLAIM.trim(),
    clinicName,
    apiDocsEnabled,
  });
}
