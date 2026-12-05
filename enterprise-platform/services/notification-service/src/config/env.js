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
    && ['localhost', '127.0.0.1'].includes(url.hostname);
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
  if (!['require', 'verify-ca', 'verify-full'].includes(databaseUrl.searchParams.get('sslmode'))) {
    throw new Error('DATABASE_URL must require PostgreSQL TLS using sslmode=require or stronger');
  }

  const port = readInteger(env.PORT, 'PORT', 3008, 1, 65535);
  const jwksUrl = parseUrl(env.JWT_JWKS_URL, 'JWT_JWKS_URL', {
    protocols: ['https:'],
    allowLocalHttp: true,
  });
  const encryptionKey = env.SMS_RECIPIENT_ENCRYPTION_KEY?.trim() || '';
  if (!/^[0-9a-f]{64}$/i.test(encryptionKey)) {
    throw new Error('SMS_RECIPIENT_ENCRYPTION_KEY must be a 32-byte hexadecimal key from the secret manager');
  }

  const smsGatewayEnabled = readBoolean(env.SMS_GATEWAY_ENABLED, 'SMS_GATEWAY_ENABLED', false);
  let smsGatewayUrl = null;
  let smsGatewayApiKey = null;
  let smsSenderId = null;
  if (smsGatewayEnabled) {
    if (!env.SMS_GATEWAY_URL?.trim() || !env.SMS_GATEWAY_API_KEY?.trim() || !env.SMS_SENDER_ID?.trim()) {
      throw new Error('SMS_GATEWAY_URL, SMS_GATEWAY_API_KEY, and SMS_SENDER_ID are required when SMS_GATEWAY_ENABLED=true');
    }
    smsGatewayUrl = parseUrl(env.SMS_GATEWAY_URL, 'SMS_GATEWAY_URL', {
      protocols: ['https:'],
      allowLocalHttp: env.NODE_ENV !== 'production',
    }).href;
    smsGatewayApiKey = env.SMS_GATEWAY_API_KEY.trim();
    smsSenderId = env.SMS_SENDER_ID.trim();
    if (!/^[A-Za-z0-9_-]{1,11}$/.test(smsSenderId)) {
      throw new Error('SMS_SENDER_ID must contain 1-11 letters, digits, underscores, or hyphens');
    }
  }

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
    jwksUrl: jwksUrl.href,
    jwtIssuer: env.JWT_ISSUER.trim(),
    jwtAudience: env.JWT_AUDIENCE.trim(),
    jwtRoleClaim: env.JWT_ROLE_CLAIM.trim(),
    encryptionKey: Buffer.from(encryptionKey, 'hex'),
    clinicName,
    apiDocsEnabled,
    smsGatewayEnabled,
    smsGatewayUrl,
    smsGatewayApiKey,
    smsSenderId,
    smsGatewayTimeoutMs: readInteger(env.SMS_GATEWAY_TIMEOUT_MS, 'SMS_GATEWAY_TIMEOUT_MS', 10000, 1000, 30000),
    smsPollIntervalMs: readInteger(env.SMS_POLL_INTERVAL_MS, 'SMS_POLL_INTERVAL_MS', 5000, 1000, 60000),
    smsMaxAttempts: readInteger(env.SMS_MAX_ATTEMPTS, 'SMS_MAX_ATTEMPTS', 5, 1, 5),
    smsRetryWindowHours: readInteger(env.SMS_RETRY_WINDOW_HOURS, 'SMS_RETRY_WINDOW_HOURS', 6, 1, 6),
    appointmentReminderHours: readInteger(env.APPOINTMENT_REMINDER_HOURS, 'APPOINTMENT_REMINDER_HOURS', 24, 1, 168),
  });
}
