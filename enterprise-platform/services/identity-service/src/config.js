import { createHash, randomBytes } from 'node:crypto';
import { URL } from 'node:url';
import { parseKey } from './auth/secret-box.js';

const SCHEMA_NAME = /^[a-z_][a-z0-9_]*$/;

function oneOf(name, value, allowed, fallback) {
  if (value === undefined || value === '') return fallback;
  if (!allowed.includes(value)) throw new Error(`${name} must be one of ${allowed.join(', ')} (got "${value}")`);
  return value;
}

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

/** PEM values may arrive with literal "\n" when set through env files or compose. */
const pem = (v) => (v ? v.replace(/\\n/g, '\n') : null);

/**
 * All settings come from the environment (SRS-MNT-02, configuration.md). Invalid values stop
 * the service at startup. Policy numbers marked [PROPOSED] in the SRS are defaults, not approvals.
 */
export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const dbSchema = env.DB_SCHEMA || 'identity_svc';
  if (!SCHEMA_NAME.test(dbSchema)) throw new Error(`DB_SCHEMA "${dbSchema}" is not a valid lowercase identifier`);

  const jwtAlg = oneOf('JWT_ALG', env.JWT_ALG, ['RS256', 'HS256'], 'RS256');
  const jwtSecret = env.JWT_SECRET || '';
  if (jwtAlg === 'HS256' && Buffer.byteLength(jwtSecret) < 32) {
    throw new Error('JWT_ALG=HS256 needs JWT_SECRET of at least 32 bytes (256 bits, NFR-SEC-01)');
  }

  const mfaMethod = oneOf('MFA_METHOD', env.MFA_METHOD, ['NONE', 'TOTP', 'SMS_OTP'], 'NONE');
  if (mfaMethod === 'SMS_OTP') throw new Error('MFA_METHOD=SMS_OTP is not available: SMS OTP awaits OD-02 / OD-05');
  const mfaKey = parseKey(env.MFA_ENCRYPTION_KEY || '');
  if (mfaMethod === 'TOTP' && !mfaKey) throw new Error('MFA_METHOD=TOTP needs MFA_ENCRYPTION_KEY (32 bytes) to encrypt secrets');

  const invitationBaseUrl = env.INVITATION_BASE_URL || (nodeEnv === 'production' ? '' : 'http://localhost:5173');
  if (invitationBaseUrl) {
    let url;
    try {
      url = new URL(invitationBaseUrl);
    } catch {
      throw new Error('INVITATION_BASE_URL must be a valid URL');
    }
    if (!['https:', 'http:'].includes(url.protocol)
      || (nodeEnv === 'production' && url.protocol !== 'https:')
      || (url.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(url.hostname))
      || url.username || url.password || url.search || url.hash) {
      throw new Error('INVITATION_BASE_URL must be HTTPS (or local HTTP outside production) without credentials, query, or fragment');
    }
  }
  const invitationDeliveryUrl = env.INVITATION_DELIVERY_URL || '';
  if (invitationDeliveryUrl) {
    let url;
    try {
      url = new URL(invitationDeliveryUrl);
    } catch {
      throw new Error('INVITATION_DELIVERY_URL must be a valid URL');
    }
    if (url.protocol !== 'https:' && !(nodeEnv !== 'production' && url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) {
      throw new Error('INVITATION_DELIVERY_URL must use HTTPS (or local HTTP outside production)');
    }
  }
  const invitationDeliveryToken = env.INVITATION_DELIVERY_TOKEN || '';
  if (invitationDeliveryUrl && Buffer.byteLength(invitationDeliveryToken) < 32) {
    throw new Error('INVITATION_DELIVERY_TOKEN must be at least 32 bytes when INVITATION_DELIVERY_URL is configured');
  }

  // WhatsSMS.io Configuration (replaces Brevo for SMS/WhatsApp)
  const whatssmsApiSecret = env.WHATSSMS_API_SECRET?.trim() || '';
  const whatssmsApiUrl = env.WHATSSMS_API_URL?.trim() || 'https://app.whatssms.io/api';
  let whatssmsUrl;
  try {
    whatssmsUrl = new URL(whatssmsApiUrl);
  } catch {
    throw new Error('WHATSSMS_API_URL must be a valid URL');
  }
  const localHttpWhatsSms = nodeEnv !== 'production'
    && whatssmsUrl.protocol === 'http:'
    && ['localhost', '127.0.0.1'].includes(whatssmsUrl.hostname)
    && !whatssmsApiSecret;
  if ((whatssmsUrl.protocol !== 'https:' && !localHttpWhatsSms)
    || whatssmsUrl.username || whatssmsUrl.password || whatssmsUrl.search || whatssmsUrl.hash) {
    throw new Error('WHATSSMS_API_URL must use HTTPS (local HTTP is allowed only without an API secret) and contain no credentials, query, or fragment');
  }
  const whatssmsSmsMode = oneOf('WHATSSMS_SMS_MODE', env.WHATSSMS_SMS_MODE, ['devices', 'credits'], 'devices');
  const whatssmsSim = env.WHATSSMS_SIM?.trim() || '1';
  const whatssmsWhatsAppAccountId = env.WHATSSMS_WHATSAPP_ACCOUNT_ID?.trim() || '';
  const brevoApiKey = env.BREVO_API_KEY?.trim() || '';
  const brevoSenderEmail = env.BREVO_SENDER_EMAIL?.trim() || '';
  const brevoSenderName = env.BREVO_SENDER_NAME?.trim() || 'ClinicCare';
  const otpCodeLength = intAtLeast('OTP_CODE_LENGTH', env.OTP_CODE_LENGTH, 6, 6);
  if (otpCodeLength !== 6) throw new Error('OTP_CODE_LENGTH must be exactly 6');
  const signingMaterial = pem(env.JWT_PRIVATE_KEY) || jwtSecret;
  const otpVerifierKey = createHash('sha256')
    .update('ClinicCare password-reset OTP verifier v1\0')
    .update(signingMaterial || randomBytes(32))
    .digest();

  // Cloudinary configuration for profile image uploads
  const cloudinaryCloudName = env.CLOUDINARY_CLOUD_NAME?.trim() || '';
  const cloudinaryApiKey = env.CLOUDINARY_API_KEY?.trim() || '';
  const cloudinaryApiSecret = env.CLOUDINARY_API_SECRET?.trim() || '';
  const cloudinaryUploadPreset = env.CLOUDINARY_UPLOAD_PRESET?.trim() || 'cliniccare_profile';

  return {
    port: intAtLeast('PORT', env.PORT, 3002, 1),
    nodeEnv,
    logLevel: oneOf('LOG_LEVEL', env.LOG_LEVEL, ['debug', 'info', 'warn', 'error'], 'info'),
    apiDocsEnabled: bool('API_DOCS_ENABLED', env.API_DOCS_ENABLED, nodeEnv !== 'production'),
    // Express "trust proxy": which hops may set X-Forwarded-For, so audit sourceIp is the client, not the gateway.
    trustProxy: env.TRUST_PROXY || 'loopback, linklocal, uniquelocal',
    databaseUrl: env.DATABASE_URL || 'postgres://clinic:clinic@localhost:5433/clinic_care',
    dbSchema,
    runMigrations: env.RUN_MIGRATIONS !== 'false',

    jwt: {
      alg: jwtAlg,
      secret: jwtSecret,
      privateKey: pem(env.JWT_PRIVATE_KEY),
      keyId: env.JWT_KEY_ID || null,
      issuer: env.JWT_ISSUER || 'identity-svc',
      audience: env.ACCESS_TOKEN_AUDIENCE || 'cliniccare-staff-apis',
    },
    // SRS-SEC-01 / OD-09 [PROPOSED]: 15 min access, 8 h refresh; idle timeout is enforced by clients.
    accessTokenTtlSec: intAtLeast('ACCESS_TOKEN_TTL_SEC', env.ACCESS_TOKEN_TTL_SEC, 900, 60),
    refreshTokenTtlSec: intAtLeast('REFRESH_TOKEN_TTL_SEC', env.REFRESH_TOKEN_TTL_SEC, 28_800, 300),
    idleTimeoutSec: intAtLeast('IDLE_TIMEOUT_SEC', env.IDLE_TIMEOUT_SEC, 1800, 60),
    // SRS-SEC-08: cost ≥ 12 is a requirement, so lower values are refused.
    bcryptCost: intAtLeast('BCRYPT_COST', env.BCRYPT_COST, 12, 12),
    mfaMethod,
    mfaEncryptionKey: mfaKey,
    // Shown in the authenticator app next to the account name.
    mfaIssuerLabel: env.MFA_ISSUER_LABEL || 'ClinicCare',
    // Lifetime of the challenge token between the password step and the code step.
    mfaChallengeTtlSec: intAtLeast('MFA_CHALLENGE_TTL_SEC', env.MFA_CHALLENGE_TTL_SEC, 300, 60),
    invitationBaseUrl,
    invitationDeliveryUrl,
    invitationDeliveryToken,
    invitationDeliveryTimeoutMs: intAtLeast('INVITATION_DELIVERY_TIMEOUT_MS', env.INVITATION_DELIVERY_TIMEOUT_MS, 5000, 1000),
    // WhatsSMS.io Configuration
    whatssmsApiSecret,
    whatssmsApiUrl,
    whatssmsSmsMode,
    whatssmsSim,
    whatssmsWhatsAppAccountId,
    brevoApiKey,
    brevoSenderEmail,
    brevoSenderName,
    // Cloudinary configuration for profile image uploads
    cloudinary: {
      cloudName: cloudinaryCloudName,
      apiKey: cloudinaryApiKey,
      apiSecret: cloudinaryApiSecret,
      uploadPreset: cloudinaryUploadPreset,
    },
    // OTP settings for forgot-password flow
    otp: {
      codeLength: otpCodeLength,
      ttlSec: intAtLeast('OTP_TTL_SEC', env.OTP_TTL_SEC, 120, 60),
      maxAttempts: intAtLeast('OTP_MAX_ATTEMPTS', env.OTP_MAX_ATTEMPTS, 3, 1),
      maxResends: intAtLeast('OTP_MAX_RESENDS', env.OTP_MAX_RESENDS, 3, 0),
      resetSessionTtlSec: intAtLeast('OTP_RESET_SESSION_TTL_SEC', env.OTP_RESET_SESSION_TTL_SEC, 600, 60),
      verifierKey: otpVerifierKey,
    },
    // Shared secret for /api/v1/internal/* (X-Internal-Token). Empty = internal endpoints refuse every call.
    internalToken: (() => {
      const v = env.INTERNAL_SERVICE_TOKEN || '';
      if (v && Buffer.byteLength(v) < 32) throw new Error('INTERNAL_SERVICE_TOKEN must be at least 32 bytes');
      return v;
    })(),

    // First Admin account, created once when no ADMIN exists (migrations.md V005). Never hardcoded.
    bootstrapAdmin: {
      username: env.BOOTSTRAP_ADMIN_USERNAME || '',
      password: env.BOOTSTRAP_ADMIN_PASSWORD || '',
      fullName: env.BOOTSTRAP_ADMIN_FULL_NAME || 'System Administrator',
    },
  };
}
