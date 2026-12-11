import crypto from 'node:crypto';
import { withTransaction } from '../db/pool.js';
import { recordAudit, SYSTEM_ROLE, SYSTEM_USER_ID } from '../audit/records.js';
import { AppError, FieldErrors } from '../http/errors.js';
import { hashPassword, passwordProblem } from './passwords.js';
import { hashRefreshToken } from './tokens.js';
import { revokeAllSessions } from './session.js';
import { getPolicy } from '../security/policy.js';
import { WHATSSMS_SMS_ENDPOINT, WHATSSMS_WHATSAPP_ENDPOINT } from '../users/invitations.js';

const OTP_DIGITS = 6;

export function generateOtpCode() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(OTP_DIGITS, '0');
}

/** Hashes the opaque client-facing challenge handle for database lookup. */
export function hashResetToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/** Creates an opaque, high-entropy client-facing reset challenge handle. */
export function newResetToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function hashOtp(config, challengeHash, code) {
  return crypto.createHmac('sha256', config.otp.verifierKey)
    .update(challengeHash)
    .update('\0')
    .update(String(code).trim())
    .digest('hex');
}

async function waitForGenericResponse(startedAt, minimumMs) {
  const remaining = minimumMs - (Date.now() - startedAt);
  if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
}

function resetAudit(audit, user, entry) {
  return {
    ...audit,
    actorId: user?.user_id ?? SYSTEM_USER_ID,
    actorRole: user?.role ?? SYSTEM_ROLE,
    ...entry,
  };
}

export function maskEmail(email) {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  return `${local[0]}***@${domain}`;
}

export function maskPhone(phone) {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return phone;
  return `${phone.startsWith('+') ? '+237 6** *** **' : '** *** **'}${digits.slice(-4)}`;
}

export function maskDestination(destination, deliveryMethod) {
  if (deliveryMethod === 'EMAIL') return maskEmail(destination);
  if (deliveryMethod === 'SMS') return maskPhone(destination);
  return destination;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidCameroonPhone(phone) {
  return /^\+2376\d{8}$/.test(phone.replace(/\s/g, ''));
}

export async function findUserByIdentifier(pool, identifier) {
  const trimmed = identifier.trim();
  const normalized = trimmed.toLowerCase();
  let { rows: [user] } = await pool.query(
    'SELECT * FROM users WHERE username = $1',
    [normalized],
  );
  if (user) return { user, identifierType: 'username' };

  if (isValidEmail(trimmed)) {
    ({ rows: [user] } = await pool.query(
      'SELECT * FROM users WHERE LOWER(email) = $1',
      [normalized],
    ));
    if (user) return { user, identifierType: 'email' };
  }

  const normalizedPhone = trimmed.replace(/\s/g, '');
  if (isValidCameroonPhone(normalizedPhone)) {
    ({ rows: [user] } = await pool.query(
      'SELECT * FROM users WHERE phone = $1',
      [normalizedPhone],
    ));
    if (user) return { user, identifierType: 'phone' };
  }

  return { user: null, identifierType: null };
}

function genericResetResponse(challengeId, deliveryMethod, config) {
  return { resetRequested: true, challengeId, deliveryMethod, expiresIn: config.otp.ttlSec };
}

export async function requestPasswordReset(deps, { identifier, deliveryMethod }, audit) {
  const { config, pool } = deps;
  const startedAt = Date.now();
  const channel = String(deliveryMethod || '').trim().toUpperCase();
  const challengeId = newResetToken();
  const response = genericResetResponse(challengeId, channel, config);

  try {
    const { user } = await findUserByIdentifier(pool, String(identifier || '').trim());
    const destination = user && (channel === 'EMAIL' ? user.email : user.phone);
    if (!user || !user.is_active || !destination || !['EMAIL', 'SMS'].includes(channel)) {
      await recordAudit(pool, resetAudit(audit, null, {
        action: 'PASSWORD_RESET_REQUESTED_UNKNOWN', resourceType: 'USER', resourceId: null,
        outcome: 'SUCCESS', details: { identifierType: 'unknown' },
      }));
      return response;
    }

    const otp = generateOtpCode();
    const pending = await createPasswordResetToken(deps, {
      user, challengeId, deliveryMethod: channel, destination, otp,
    });
    if (!pending) {
      await recordAudit(pool, resetAudit(audit, null, {
        action: 'PASSWORD_RESET_REQUESTED_UNKNOWN', resourceType: 'USER', resourceId: null,
        outcome: 'SUCCESS', details: { identifierType: 'unknown' },
      }));
      return response;
    }

    const delivery = await deliverOtp(config, {
      channel, recipient: destination, otp, fullName: user.full_name, maskedDestination: pending.maskedDestination,
    });
    if (delivery.status === 'accepted'
      && await activatePasswordResetToken(deps, pending.tokenId, user, channel, audit)) return response;

    await discardPendingPasswordResetToken(pool, pending.tokenId);
    await recordAudit(pool, resetAudit(audit, user, {
      action: 'PASSWORD_RESET_DELIVERY_RECORDED', resourceType: 'USER', resourceId: user.user_id,
      outcome: 'FAILURE', details: { channel, failureCode: delivery.failureCode || 'CHALLENGE_NOT_ACTIVATED' },
    }));
    return response;
  } finally {
    await waitForGenericResponse(startedAt, config.invitationDeliveryTimeoutMs);
  }
}

/** Inserts a pending challenge without invalidating the previously delivered challenge. */
export async function createPasswordResetToken(deps, { user, challengeId, deliveryMethod, destination, otp }) {
  const { config, pool } = deps;
  const challengeHash = hashResetToken(challengeId);
  const otpHash = hashOtp(config, challengeHash, otp);
  const expiresAt = new Date(Date.now() + config.otp.ttlSec * 1000);
  const maskedDestination = maskDestination(destination, deliveryMethod);

  const tokenId = await withTransaction(pool, async (client) => {
    const { rows: [lockedUser] } = await client.query(
      'SELECT user_id, is_active FROM users WHERE user_id = $1 FOR UPDATE',
      [user.user_id],
    );
    if (!lockedUser?.is_active) return null;
    const { rows: [row] } = await client.query(
      `INSERT INTO password_reset_tokens
         (user_id, token_hash, otp_hash, delivery_method, destination, masked_destination, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING token_id`,
      [user.user_id, challengeHash, otpHash, deliveryMethod, destination, maskedDestination, expiresAt],
    );
    return row.token_id;
  });

  return tokenId ? { tokenId, maskedDestination } : null;
}

async function activatePasswordResetToken(deps, tokenId, user, deliveryMethod, audit) {
  return withTransaction(deps.pool, async (client) => {
    const { rows: [lockedUser] } = await client.query(
      'SELECT user_id, role, is_active FROM users WHERE user_id = $1 FOR UPDATE',
      [user.user_id],
    );
    if (!lockedUser?.is_active) return false;
    const { rows: [candidate] } = await client.query(
      `SELECT token_id FROM password_reset_tokens
       WHERE token_id = $1 AND user_id = $2 AND consumed_at IS NULL AND delivered_at IS NULL AND expires_at > NOW()
       FOR UPDATE`,
      [tokenId, user.user_id],
    );
    if (!candidate) return false;
    await client.query(
      `UPDATE password_reset_tokens SET consumed_at = NOW()
       WHERE user_id = $1 AND token_id <> $2 AND consumed_at IS NULL AND delivered_at IS NOT NULL`,
      [user.user_id, tokenId],
    );
    await client.query('UPDATE password_reset_tokens SET delivered_at = NOW() WHERE token_id = $1', [tokenId]);
    await recordAudit(client, resetAudit(audit, lockedUser, {
      action: 'PASSWORD_RESET_DELIVERY_RECORDED', resourceType: 'USER', resourceId: user.user_id,
      outcome: 'SUCCESS', details: { deliveryMethod },
    }));
    return true;
  });
}

async function discardPendingPasswordResetToken(pool, tokenId) {
  await pool.query(
    `UPDATE password_reset_tokens SET consumed_at = NOW()
     WHERE token_id = $1 AND delivered_at IS NULL AND consumed_at IS NULL`,
    [tokenId],
  );
}

function resetRejection(status, code, messageKey, user, reason) {
  return { rejection: { status, code, messageKey }, user, reason };
}

export async function verifyResetCode(deps, { challengeId, code }, audit) {
  const errors = new FieldErrors();
  if (typeof challengeId !== 'string' || !challengeId.trim()) errors.add('challengeId', 'REQUIRED');
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) errors.add('code', 'INVALID_VALUE');
  errors.throwIfAny();

  const { config, pool } = deps;
  const challengeHash = hashResetToken(challengeId);
  const result = await withTransaction(pool, async (client) => {
    const { rows: [token] } = await client.query(
      `SELECT t.*, u.role, u.is_active
       FROM password_reset_tokens t JOIN users u ON u.user_id = t.user_id
       WHERE t.token_hash = $1 AND t.delivered_at IS NOT NULL
       FOR UPDATE OF t, u`,
      [challengeHash],
    );
    if (!token) return resetRejection(400, 'ERR_OTP_INVALID', 'INVALID_TOKEN', null, 'TOKEN_NOT_FOUND');
    if (!token.is_active) return resetRejection(400, 'ERR_OTP_INVALID', 'INVALID_TOKEN', token, 'ACCOUNT_INACTIVE');
    if (token.consumed_at) return resetRejection(400, 'ERR_OTP_INVALID', 'TOKEN_ALREADY_USED', token, 'TOKEN_ALREADY_USED');
    if (token.expires_at <= new Date()) {
      await client.query('UPDATE password_reset_tokens SET consumed_at = NOW() WHERE token_id = $1', [token.token_id]);
      return resetRejection(400, 'ERR_OTP_EXPIRED', 'OTP_EXPIRED', token, 'TOKEN_EXPIRED');
    }
    if (token.attempts >= config.otp.maxAttempts) {
      return resetRejection(400, 'ERR_OTP_INVALID', 'MAX_ATTEMPTS_EXCEEDED', token, 'MAX_ATTEMPTS_EXCEEDED');
    }

    await client.query('UPDATE password_reset_tokens SET attempts = attempts + 1 WHERE token_id = $1', [token.token_id]);
    const supplied = Buffer.from(hashOtp(config, challengeHash, code), 'hex');
    const stored = token.otp_hash ? Buffer.from(token.otp_hash, 'hex') : Buffer.alloc(32);
    if (supplied.length !== stored.length || !crypto.timingSafeEqual(supplied, stored)) {
      return resetRejection(400, 'ERR_OTP_INVALID', 'INVALID_CODE', token, 'INVALID_CODE');
    }

    await client.query('UPDATE password_reset_tokens SET consumed_at = NOW() WHERE token_id = $1', [token.token_id]);
    const resetSessionToken = crypto.randomBytes(32).toString('base64url');
    const sessionTokenHash = hashRefreshToken(resetSessionToken);
    const expiresIn = config.otp.resetSessionTtlSec;
    const expiresAt = new Date(Date.now() + expiresIn * 1000);
    await client.query(
      `INSERT INTO password_reset_sessions (user_id, token_hash, reset_token_id, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [token.user_id, sessionTokenHash, token.token_id, expiresAt],
    );
    await recordAudit(client, resetAudit(audit, token, {
      action: 'PASSWORD_RESET_VERIFIED', resourceType: 'USER', resourceId: token.user_id,
    }));
    return { resetSessionToken, expiresIn };
  });

  if (result.rejection) {
    await recordAudit(pool, resetAudit(audit, result.user, {
      action: 'PASSWORD_RESET_VERIFY_FAILED', resourceType: 'USER', resourceId: result.user?.user_id ?? null,
      outcome: 'FAILURE', details: { reason: result.reason },
    }));
    throw new AppError(result.rejection.status, result.rejection.code, result.rejection.messageKey);
  }
  return result;
}

export async function resendResetCode(deps, { challengeId }, audit) {
  const errors = new FieldErrors();
  if (typeof challengeId !== 'string' || !challengeId.trim()) errors.add('challengeId', 'REQUIRED');
  errors.throwIfAny();

  const { config, pool } = deps;
  const challengeHash = hashResetToken(challengeId);
  const { rows: [token] } = await pool.query(
    `SELECT t.*, u.role, u.is_active, u.full_name
     FROM password_reset_tokens t JOIN users u ON u.user_id = t.user_id
     WHERE t.token_hash = $1 AND t.delivered_at IS NOT NULL`,
    [challengeHash],
  );
  if (!token || token.consumed_at || !token.is_active) throw new AppError(400, 'ERR_OTP_INVALID', 'INVALID_TOKEN');
  if (token.expires_at <= new Date()) throw new AppError(400, 'ERR_OTP_EXPIRED', 'OTP_EXPIRED');
  if (token.resends >= config.otp.maxResends) throw new AppError(400, 'ERR_OTP_INVALID', 'RESEND_LIMIT_EXCEEDED');

  const otp = generateOtpCode();
  const delivery = await deliverOtp(config, {
    channel: token.delivery_method,
    recipient: token.destination,
    otp,
    fullName: token.full_name,
    maskedDestination: token.masked_destination,
  });
  if (delivery.status !== 'accepted') {
    await recordAudit(pool, resetAudit(audit, token, {
      action: 'PASSWORD_RESET_RESEND_FAILED', resourceType: 'USER', resourceId: token.user_id,
      outcome: 'FAILURE', details: { failureCode: delivery.failureCode || 'PROVIDER_UNAVAILABLE' },
    }));
    return { resetRequested: true };
  }

  const updated = await withTransaction(pool, async (client) => {
    await client.query('SELECT user_id FROM users WHERE user_id = $1 FOR UPDATE', [token.user_id]);
    const { rows: [current] } = await client.query(
      'SELECT * FROM password_reset_tokens WHERE token_id = $1 FOR UPDATE',
      [token.token_id],
    );
    if (!current || current.consumed_at || current.expires_at <= new Date() || current.resends >= config.otp.maxResends) return false;
    await client.query(
      `UPDATE password_reset_tokens
       SET otp_hash = $2, expires_at = $3, attempts = 0, resends = resends + 1
       WHERE token_id = $1`,
      [token.token_id, hashOtp(config, challengeHash, otp), new Date(Date.now() + config.otp.ttlSec * 1000)],
    );
    await recordAudit(client, resetAudit(audit, token, {
      action: 'PASSWORD_RESET_RESENT', resourceType: 'USER', resourceId: token.user_id,
      details: { deliveryMethod: token.delivery_method, resendCount: current.resends + 1 },
    }));
    return true;
  });
  if (!updated) {
    await recordAudit(pool, resetAudit(audit, token, {
      action: 'PASSWORD_RESET_RESEND_FAILED', resourceType: 'USER', resourceId: token.user_id,
      outcome: 'FAILURE', details: { reason: 'CHALLENGE_CHANGED_DURING_DELIVERY' },
    }));
  }
  return { resetRequested: true };
}

export async function resetPassword(deps, { resetSessionToken, newPassword }, audit) {
  const errors = new FieldErrors();
  if (typeof resetSessionToken !== 'string' || !resetSessionToken.trim()) errors.add('resetSessionToken', 'REQUIRED');
  if (typeof newPassword !== 'string' || !newPassword) errors.add('newPassword', 'REQUIRED');
  errors.throwIfAny();
  const passwordIssue = passwordProblem(newPassword, await getPolicy(deps.pool));
  if (passwordIssue) {
    errors.add('newPassword', passwordIssue);
    errors.throwIfAny();
  }

  const { config, pool } = deps;
  const sessionTokenHash = hashRefreshToken(resetSessionToken);
  return withTransaction(pool, async (client) => {
    const { rows: [session] } = await client.query(
      `SELECT s.*, u.role
       FROM password_reset_sessions s JOIN users u ON u.user_id = s.user_id
       WHERE s.token_hash = $1 FOR UPDATE OF s, u`,
      [sessionTokenHash],
    );
    if (!session) throw new AppError(400, 'ERR_OTP_INVALID', 'INVALID_SESSION_TOKEN');
    if (session.expires_at <= new Date()) throw new AppError(400, 'ERR_OTP_EXPIRED', 'SESSION_EXPIRED');
    if (session.consumed_at) throw new AppError(400, 'ERR_OTP_INVALID', 'SESSION_ALREADY_USED');

    const passwordHash = await hashPassword(newPassword, config.bcryptCost);
    await client.query(
      'UPDATE users SET password_hash = $2, must_change_password = FALSE WHERE user_id = $1',
      [session.user_id, passwordHash],
    );
    const revoked = await revokeAllSessions(client, session.user_id, 'PASSWORD_RESET');
    await client.query('UPDATE password_reset_sessions SET consumed_at = NOW() WHERE session_id = $1', [session.session_id]);
    await recordAudit(client, resetAudit(audit, session, {
      action: 'PASSWORD_RESET_COMPLETED', resourceType: 'USER', resourceId: session.user_id,
      details: { revokedSessions: revoked },
    }));
    return { resetComplete: true };
  });
}

export async function deliverOtp(config, { channel, recipient, otp, fullName, maskedDestination }) {
  const ttl = config.otp.ttlSec;
  const message = [
    `Hello ${fullName},`,
    `Your ClinicCare password reset code is: ${otp}`,
    `This code expires in ${ttl} seconds.`,
    'If you did not request this, please ignore this message.',
    '',
    `Bonjour ${fullName},`,
    `Votre code de réinitialisation de mot de passe ClinicCare est : ${otp}`,
    `Ce code expire dans ${ttl} secondes.`,
    "Si vous n'avez pas fait cette demande, ignorez ce message.",
  ].join('\n');

  try {
    if (channel === 'EMAIL') {
      if (!config.brevoApiKey || !config.brevoSenderEmail) return { status: 'failed', failureCode: 'PROVIDER_NOT_CONFIGURED' };
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': config.brevoApiKey, accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify({
          sender: { name: config.brevoSenderName || 'ClinicCare', email: config.brevoSenderEmail },
          to: [{ name: fullName, email: recipient }],
          subject: 'ClinicCare - Your password reset code',
          textContent: message,
          htmlContent: otpEmailHtml(fullName, otp, maskedDestination, ttl),
          tags: ['cliniccare', 'password_reset'],
        }),
        signal: AbortSignal.timeout(config.invitationDeliveryTimeoutMs),
      });
      return response.ok ? { status: 'accepted' } : { status: 'failed', failureCode: `PROVIDER_HTTP_${response.status}` };
    }

    if (!config.whatssmsApiSecret) return { status: 'failed', failureCode: 'PROVIDER_NOT_CONFIGURED' };
    let url;
    const formData = new FormData();
    formData.append('secret', config.whatssmsApiSecret);
    if (channel === 'SMS') {
      url = `${config.whatssmsApiUrl}${WHATSSMS_SMS_ENDPOINT}`;
      formData.append('mode', config.whatssmsSmsMode || 'devices');
      formData.append('phone', recipient);
      formData.append('message', `ClinicCare: Your password reset code is ${otp}. It expires in ${ttl} seconds. Do not share this code.`);
      formData.append('sim', config.whatssmsSim || '1');
    } else if (channel === 'WHATSAPP' && config.whatssmsWhatsAppAccountId) {
      url = `${config.whatssmsApiUrl}${WHATSSMS_WHATSAPP_ENDPOINT}`;
      formData.append('account', config.whatssmsWhatsAppAccountId);
      formData.append('recipient', recipient);
      formData.append('type', 'text');
      formData.append('message', `ClinicCare: Your password reset code is ${otp}. It expires in ${ttl} seconds.`);
    } else return { status: 'failed', failureCode: 'CHANNEL_NOT_SUPPORTED' };

    const response = await fetch(url, { method: 'POST', body: formData, signal: AbortSignal.timeout(config.invitationDeliveryTimeoutMs) });
    const data = await response.json().catch(() => ({}));
    return response.ok && data.status === 'success'
      ? { status: 'accepted' }
      : { status: 'failed', failureCode: `PROVIDER_HTTP_${response.status}` };
  } catch (error) {
    const failureCode = error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'PROVIDER_TIMEOUT' : 'PROVIDER_UNAVAILABLE';
    return { status: 'failed', failureCode };
  }
}

function otpEmailHtml(fullName, otp, maskedDestination, ttlSeconds) {
  const safeName = escapeHtml(fullName);
  const safeOtp = escapeHtml(otp);
  const safeDest = escapeHtml(maskedDestination);
  const safeTtl = escapeHtml(ttlSeconds);
  return `<!doctype html><html><body><h1>ClinicCare Password Reset</h1><p>Hello ${safeName},</p><p>You requested a password reset for ${safeDest}.</p><p>Your one-time code is <strong>${safeOtp}</strong>.</p><p>This code expires in <strong>${safeTtl} seconds</strong>.</p><p>Bonjour ${safeName}, votre code est <strong>${safeOtp}</strong> et expire dans <strong>${safeTtl} secondes</strong>.</p></body></html>`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
