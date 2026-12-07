import { z } from 'zod';

const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
// Opt-in flags: only the exact value `true` enables them; empty (as left by an env template) means unset.
const optInFlag = z.enum(['true', 'false', '']).default('');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8008),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  // Staff tokens come from identity-service: RS256 verified against its JWKS (JWKS_URL). The HS256 shared
  // secret is kept only for local development and tests without identity-service.
  JWKS_URL: z.string().optional().default(''),
  JWT_ISSUER: z.string().optional().default(''),
  JWKS_ALLOW_HTTP: optInFlag,
  STAFF_JWT_SECRET: z.string().optional().default('')
    .refine((value) => !value || Buffer.byteLength(value) >= 32, 'STAFF_JWT_SECRET must contain at least 32 bytes'),
  STAFF_JWT_AUDIENCE: z.string().optional().default(''),
  STAFF_JWT_ISSUER: z.string().optional().default(''),
  PATIENT_SERVICE_URL: z.string().url().default('http://localhost:8002'),
  EVENT_BUS_URL: z.string().default(''),
  EVENT_BUS_TOKEN: z.string().optional().default(''),
  EVENT_BUS_OPTIONAL: optInFlag,
  EVENT_BUS_ALLOW_HTTP: optInFlag,
  PATIENT_SERVICE_ALLOW_HTTP: optInFlag,
  API_DOCS_ENABLED: z.enum(['true', 'false']).optional(),
  CLINIC_TIMEZONE: z.string().default('Africa/Douala'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  OUTBOX_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(1000),
  OUTBOX_MAX_ATTEMPTS: z.coerce.number().int().positive().default(8),
  OUTBOX_BASE_DELAY_MS: z.coerce.number().int().positive().default(1000),
  OUTBOX_MAX_DELAY_MS: z.coerce.number().int().positive().default(300000),
  ANC_PROTOCOLS_JSON: z.string().default('[]'),
  REMINDERS_ENABLED: z.enum(['true', 'false']).default('false'),
  UPCOMING_REMINDER_HOURS: z.coerce.number().int().positive().default(24),
  MISSED_REMINDER_HOURS: z.coerce.number().int().positive().default(48),
  PARTOGRAPH_ENABLED: z.enum(['true', 'false']).default('false'),
  PARTOGRAPH_TEMPLATE_JSON: z.string().optional().default(''),
  DELIVERY_CAPTURE_ENABLED: z.enum(['true', 'false']).default('false'),
});

function parseJson(value, name, _fallback) {
  try {
    return JSON.parse(value);
  } catch {
    throw new Error(`${name} must be valid JSON`);
  }
}

function validateProtocolList(value) {
  if (!Array.isArray(value)) throw new Error('ANC_PROTOCOLS_JSON must be a JSON array');
  const seen = new Set();
  for (const protocol of value) {
    if (!protocol || typeof protocol.protocolId !== 'string' || typeof protocol.version !== 'string' ||
      !Array.isArray(protocol.milestones)) throw new Error('Each ANC protocol requires protocolId, version, and milestones');
    const key = `${protocol.protocolId}@${protocol.version}`;
    if (seen.has(key)) throw new Error(`Duplicate ANC protocol ${key}`);
    seen.add(key);
    for (const milestone of protocol.milestones) {
      if (!Number.isInteger(milestone.visitNumber) || milestone.visitNumber < 1 ||
        !Number.isInteger(milestone.gestationalAgeWeeks) || milestone.gestationalAgeWeeks < 0 ||
        milestone.gestationalAgeWeeks > 42) {
        throw new Error(`Invalid milestone in ANC protocol ${key}`);
      }
    }
  }
  return value;
}

function validateTemplate(value) {
  if (!value) return null;
  const template = parseJson(value, 'PARTOGRAPH_TEMPLATE_JSON');
  const allowedFields = new Set([
    'cervicalDilation', 'foetalDescent', 'uterineContractions', 'maternalPulse',
    'foetalHeartRate', 'liquor', 'moulding', 'oxytocin', 'drugs', 'urine',
  ]);
  if (!template || typeof template.version !== 'string' || !Array.isArray(template.fields) ||
    template.fields.some((field) => typeof field !== 'string' || !allowedFields.has(field))) {
    throw new Error('PARTOGRAPH_TEMPLATE_JSON requires a version and an array of field names');
  }
  return template;
}

export function loadConfig(env = process.env) {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new Error(`Invalid configuration: ${first.path.join('.')}: ${first.message}`);
  }
  const value = parsed.data;
  if (value.EVENT_BUS_URL && !z.string().url().safeParse(value.EVENT_BUS_URL).success) {
    throw new Error('Invalid configuration: EVENT_BUS_URL');
  }
  // Patient lookups forward the caller's identity-service access token, a credential other services accept too: it is
  // sent only over https, to this host, or with an explicit isolated-network opt-in (PATIENT_SERVICE_ALLOW_HTTP=true).
  const patientUrl = new URL(value.PATIENT_SERVICE_URL);
  if (patientUrl.protocol !== 'https:' && !LOOPBACK_HOSTS.includes(patientUrl.hostname) && value.PATIENT_SERVICE_ALLOW_HTTP !== 'true') {
    throw new Error('Invalid configuration: PATIENT_SERVICE_URL must use https (it receives staff tokens), or PATIENT_SERVICE_ALLOW_HTTP=true on an isolated network');
  }
  // The bearer token must not cross the network in clear text: https, this host, or an explicit isolated-network opt-in.
  if (value.EVENT_BUS_URL && value.EVENT_BUS_TOKEN) {
    const busUrl = new URL(value.EVENT_BUS_URL);
    if (busUrl.protocol !== 'https:' && !LOOPBACK_HOSTS.includes(busUrl.hostname) && value.EVENT_BUS_ALLOW_HTTP !== 'true') {
      throw new Error('Invalid configuration: EVENT_BUS_URL must use https when EVENT_BUS_TOKEN is set (or EVENT_BUS_ALLOW_HTTP=true on an isolated network)');
    }
  }
  try {
    new Intl.DateTimeFormat('en', { timeZone: value.CLINIC_TIMEZONE });
  } catch {
    throw new Error('Invalid configuration: CLINIC_TIMEZONE');
  }
  // With no transport, outbox events are kept as UNROUTED, not delivered. Production must either name the
  // transport or accept that explicitly (no consumer of maternity events exists yet in the platform).
  if (value.NODE_ENV === 'production' && !value.EVENT_BUS_URL && value.EVENT_BUS_OPTIONAL !== 'true') {
    throw new Error('Production requires EVENT_BUS_URL (or EVENT_BUS_OPTIONAL=true to keep events as UNROUTED)');
  }
  const jwksUrl = value.JWKS_URL.trim();
  if (jwksUrl) {
    let url;
    try { url = new URL(jwksUrl); } catch { throw new Error('Invalid configuration: JWKS_URL'); }
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid configuration: JWKS_URL');
    // Plain HTTP lets anyone on the key-fetch path substitute the signing keys: allowed to this host, or when the
    // operator accepts it explicitly for an isolated network (JWKS_ALLOW_HTTP=true, set by docker-compose).
    if (url.protocol === 'http:' && !LOOPBACK_HOSTS.includes(url.hostname) && value.JWKS_ALLOW_HTTP !== 'true') {
      throw new Error('Invalid configuration: JWKS_URL must use https (or JWKS_ALLOW_HTTP=true on an isolated network)');
    }
  } else if (!value.STAFF_JWT_SECRET) {
    throw new Error('Invalid configuration: JWKS_URL is required (STAFF_JWT_SECRET only for local development)');
  }
  if (value.NODE_ENV === 'production' && !jwksUrl) {
    throw new Error('Invalid configuration: JWKS_URL is required when NODE_ENV=production (tokens come from identity-svc)');
  }
  const staffJwtIssuer = (value.STAFF_JWT_ISSUER || value.JWT_ISSUER).trim() || undefined;
  if (value.NODE_ENV === 'production' && !staffJwtIssuer) {
    throw new Error('Invalid configuration: JWT_ISSUER is required when NODE_ENV=production');
  }
  const protocols = validateProtocolList(parseJson(value.ANC_PROTOCOLS_JSON, 'ANC_PROTOCOLS_JSON'));
  const partographTemplate = validateTemplate(value.PARTOGRAPH_TEMPLATE_JSON);
  if (value.PARTOGRAPH_ENABLED === 'true' && !partographTemplate) {
    throw new Error('PARTOGRAPH_ENABLED requires an approved PARTOGRAPH_TEMPLATE_JSON');
  }
  return {
    nodeEnv: value.NODE_ENV,
    port: value.PORT,
    databaseUrl: value.DATABASE_URL,
    dbSchema: 'maternity_db',
    jwksUrl: jwksUrl || undefined,
    staffJwtSecret: jwksUrl ? undefined : value.STAFF_JWT_SECRET,
    // identity-service tokens carry no `aud`: with JWKS the audience is checked only when set explicitly;
    // the local HS256 mode keeps its historical default.
    staffJwtAudience: value.STAFF_JWT_AUDIENCE.trim() || (jwksUrl ? undefined : 'cliniccare-staff-portal'),
    staffJwtIssuer,
    patientServiceUrl: value.PATIENT_SERVICE_URL,
    eventBusUrl: value.EVENT_BUS_URL,
    eventBusToken: value.EVENT_BUS_TOKEN,
    apiDocsEnabled: value.API_DOCS_ENABLED === undefined
      ? value.NODE_ENV !== 'production' : value.API_DOCS_ENABLED === 'true',
    clinicTimezone: value.CLINIC_TIMEZONE,
    logLevel: value.LOG_LEVEL,
    outbox: {
      pollIntervalMs: value.OUTBOX_POLL_INTERVAL_MS,
      maxAttempts: value.OUTBOX_MAX_ATTEMPTS,
      baseDelayMs: value.OUTBOX_BASE_DELAY_MS,
      maxDelayMs: value.OUTBOX_MAX_DELAY_MS,
    },
    ancProtocols: protocols,
    remindersEnabled: value.REMINDERS_ENABLED === 'true',
    upcomingReminderHours: value.UPCOMING_REMINDER_HOURS,
    missedReminderHours: value.MISSED_REMINDER_HOURS,
    partographEnabled: value.PARTOGRAPH_ENABLED === 'true',
    partographTemplate,
    deliveryCaptureEnabled: value.DELIVERY_CAPTURE_ENABLED === 'true',
  };
}
