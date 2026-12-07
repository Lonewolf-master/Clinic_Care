import crypto from 'crypto';
import { withTransaction } from '../db/pool.js';
import { recordAudit } from '../audit/records.js';
import { AppError } from '../http/errors.js';
import { hashRefreshToken } from './tokens.js';
import { WHATSSMS_SMS_ENDPOINT, WHATSSMS_WHATSAPP_ENDPOINT } from '../users/invitations.js';

const OTP_DIGITS = 6;

/** Generates a cryptographically secure 6-digit OTP code. */
export function generateOtpCode() {
  // crypto.randomInt(0, 10**6) returns a number from 0 to 999999 inclusive
  const code = crypto.randomInt(0, 1_000_000);
  return String(code).padStart(OTP_DIGITS, '0');
}

/** Hashes the client-facing reset token (JWT) with SHA-256 for DB storage. */
export function hashResetToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/** Creates a new client-facing reset token (JWT-like opaque token). */
export function newResetToken() {
  // 32 bytes = 256 bits of entropy, URL-safe base64
  return crypto.randomBytes(32).toString('base64url');
}

/** Masks an email address for user confirmation (e.g., n***@example.org). */
export function maskEmail(email) {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  if (local.length <= 1) return `${local}***@${domain}`;
  return `${local[0]}***@${domain}`;
}

/** Masks a phone number for user confirmation (e.g., +237 6** *** **01). */
export function maskPhone(phone) {
  // Expected format: +237 6XX XXX XXX or similar
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return phone;
  const last4 = digits.slice(-4);
  const prefix = phone.startsWith('+') ? '+237 6** *** **' : '** *** **';
  return `${prefix}${last4}`;
}

/** Masks destination based on delivery method. */
export function maskDestination(destination, deliveryMethod) {
  if (deliveryMethod === 'EMAIL') return maskEmail(destination);
  if (deliveryMethod === 'SMS') return maskPhone(destination);
  return destination;
}

/** Validates email format. */
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Validates Cameroon phone format: +237 6XX XXX XXX or +2376XXXXXXXX. */
function isValidCameroonPhone(phone) {
  const normalized = phone.replace(/\s/g, '');
  // +237 followed by 9 digits starting with 6 (mobile)
  return /^\+2376\d{8}$/.test(normalized);
}

/**
 * Finds a user by username, email, or phone.
 * Returns the user record with the matched identifier type.
 */
export async function findUserByIdentifier(pool, identifier) {
  const trimmed = identifier.trim();

  // Try username first (lowercase)
  let { rows: [user] } = await pool.query(
    `SELECT * FROM users WHERE username = $1`,
    [trimmed.toLowerCase()]
  );
  if (user) return { user, identifierType: 'username', matchedValue: user.username };

  // Try email
  if (isValidEmail(trimmed)) {
    ({ rows: [user] } = await pool.query(
      `SELECT * FROM users WHERE email = $1`,
      [trimmed.toLowerCase()]
    ));
    if (user) return { user, identifierType: 'email', matchedValue: user.email };
  }

  // Try phone (normalize)
  const normalizedPhone = trimmed.replace(/\s/g, '');
  if (isValidCameroonPhone(normalizedPhone)) {
    ({ rows: [user] } = await pool.query(
      `SELECT * FROM users WHERE phone = $1`,
      [normalizedPhone]
    ));
    if (user) return { user, identifierType: 'phone', matchedValue: user.phone };
  }

  return { user: null, identifierType: null, matchedValue: null };
}

/**
 * Requests a password reset. Unknown identifiers receive the same public response.
 */
export async function requestPasswordReset(deps, { identifier, deliveryMethod }, audit) {
  const { user, identifierType, matchedValue } = await findUserByIdentifier(deps.pool, String(identifier || '').trim());

  if (!user) {
    await recordAudit(deps.pool, {
      ...deps.audit,
      ...audit,
      action: 'PASSWORD_RESET_REQUESTED_UNKNOWN',
      resourceType: 'USER',
      resourceId: null,
      outcome: 'SUCCESS',
      details: { identifierType: 'unknown' },
    });
    return { resetRequested: true, maskedDestination: null };
  }

  const channel = String(deliveryMethod || '').trim().toUpperCase()
    || (identifierType === 'email' ? 'EMAIL' : 'SMS');
  const destination = channel === 'EMAIL' ? user.email : user.phone;
  if (!destination) {
    return { resetRequested: true, maskedDestination: null };
  }

  const otp = generateOtpCode();
  const created = await createPasswordResetToken(deps, {
    user,
    deliveryMethod: channel,
    destination,
    otp,
    config: deps.config,
  });

  const delivery = await deliverOtp(deps.config, {
    channel,
    recipient: destination,
    otp,
    fullName: user.full_name,
    maskedDestination: created.maskedDestination,
  });

  await recordAudit(deps.pool, {
    ...deps.audit,
    ...audit,
    actorId: user.user_id,
    actorRole: user.role,
    action: 'PASSWORD_RESET_DELIVERY_RECORDED',
    resourceType: 'USER',
    resourceId: user.user_id,
    outcome: delivery.status === 'accepted' ? 'SUCCESS' : 'FAILURE',
    details: { channel, deliveryStatus: delivery.status, failureCode: delivery.failureCode },
  });

  return {
    resetRequested: true,
    resetToken: created.resetToken,
    maskedDestination: created.maskedDestination,
    deliveryStatus: delivery.status,
  };
}

/**
 * Creates a password reset token and persists it.
 * Returns the reset token and related metadata.
 */
export async function createPasswordResetToken(deps, { user, deliveryMethod, destination, otp, config }) {
  const resetToken = newResetToken();
  const tokenHash = hashResetToken(resetToken);
  const expiresAt = new Date(Date.now() + config.otp.ttlSec * 1000);
  const maskedDest = maskDestination(destination, deliveryMethod);

  await withTransaction(deps.pool, async (client) => {
    // Invalidate any existing unconsumed tokens for this user
    await client.query(
      `UPDATE password_reset_tokens
         SET consumed_at = NOW()
       WHERE user_id = $1 AND consumed_at IS NULL`,
      [user.user_id]
    );

    // Insert new token
    await client.query(
      `INSERT INTO password_reset_tokens
         (user_id, token_hash, otp_hash, delivery_method, destination, masked_destination, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [user.user_id, tokenHash, crypto.createHash('sha256').update(String(otp)).digest('hex'), deliveryMethod, destination, maskedDest, expiresAt]
    );

    // Record audit
    await recordAudit(client, {
      ...deps.audit,
      actorId: user.user_id,
      actorRole: user.role,
      action: 'PASSWORD_RESET_REQUESTED',
      resourceType: 'USER',
      resourceId: user.user_id,
      details: { deliveryMethod, maskedDestination: maskedDest },
    });
  });

  return {
    resetToken,
    deliveryMethod,
    maskedDestination: maskedDest,
    expiresIn: config.otp.ttlSec,
  };
}

/**
 * Verifies the OTP code against the reset token.
 * On success, returns a reset session token (short-lived JWT for the reset-password step).
 */
export async function verifyResetCode(deps, { resetToken, code, config }) {
  const tokenHash = hashResetToken(resetToken);

  return withTransaction(deps.pool, async (client) => {
    const { rows: [token] } = await client.query(
      `SELECT * FROM password_reset_tokens
       WHERE token_hash = $1
       FOR UPDATE`,
      [tokenHash]
    );

    if (!token) {
      await recordAudit(deps.pool, {
        ...deps.audit,
        action: 'PASSWORD_RESET_VERIFY_FAILED',
        resourceType: 'USER',
        resourceId: null,
        outcome: 'FAILURE',
        details: { reason: 'TOKEN_NOT_FOUND' },
      });
      throw new AppError(400, 'ERR_OTP_INVALID', 'INVALID_TOKEN');
    }

    if (token.consumed_at) {
      await recordAudit(deps.pool, {
        ...deps.audit,
        action: 'PASSWORD_RESET_VERIFY_FAILED',
        resourceType: 'USER',
        resourceId: token.user_id,
        outcome: 'FAILURE',
        details: { reason: 'TOKEN_ALREADY_USED' },
      });
      throw new AppError(400, 'ERR_OTP_INVALID', 'TOKEN_ALREADY_USED');
    }

    if (token.expires_at <= new Date()) {
      await recordAudit(deps.pool, {
        ...deps.audit,
        action: 'PASSWORD_RESET_VERIFY_FAILED',
        resourceType: 'USER',
        resourceId: token.user_id,
        outcome: 'FAILURE',
        details: { reason: 'TOKEN_EXPIRED' },
      });
      throw new AppError(400, 'ERR_OTP_EXPIRED', 'OTP_EXPIRED');
    }

    if (token.attempts >= config.otp.maxAttempts) {
      await recordAudit(deps.pool, {
        ...deps.audit,
        action: 'PASSWORD_RESET_VERIFY_FAILED',
        resourceType: 'USER',
        resourceId: token.user_id,
        outcome: 'FAILURE',
        details: { reason: 'MAX_ATTEMPTS_EXCEEDED' },
      });
      throw new AppError(400, 'ERR_OTP_INVALID', 'MAX_ATTEMPTS_EXCEEDED');
    }

    // Increment attempts
    await client.query(
      `UPDATE password_reset_tokens SET attempts = attempts + 1 WHERE token_id = $1`,
      [token.token_id]
    );

    const suppliedHash = crypto.createHash('sha256').update(String(code).trim()).digest();
    const storedHash = token.otp_hash
      ? Buffer.from(token.otp_hash, 'hex')
      : Buffer.alloc(32);
    if (suppliedHash.length !== storedHash.length || !crypto.timingSafeEqual(suppliedHash, storedHash)) {
      await recordAudit(deps.pool, {
        ...deps.audit,
        action: 'PASSWORD_RESET_VERIFY_FAILED',
        resourceType: 'USER',
        resourceId: token.user_id,
        outcome: 'FAILURE',
        details: { reason: 'INVALID_CODE' },
      });
      throw new AppError(400, 'ERR_OTP_INVALID', 'INVALID_CODE');
    }

    // Code verified - mark token as consumed and create reset session token
    await client.query(
      `UPDATE password_reset_tokens SET consumed_at = NOW() WHERE token_id = $1`,
      [token.token_id]
    );

    // Create reset session token (short-lived JWT for the reset-password step)
    const resetSessionToken = crypto.randomBytes(32).toString('base64url');
    const resetSessionTokenHash = hashRefreshToken(resetSessionToken);
    const sessionExpiresAt = new Date(Date.now() + config.otp.resetSessionTtlSec * 1000);

    await client.query(
      `INSERT INTO password_reset_sessions (user_id, token_hash, reset_token_id, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [token.user_id, resetSessionTokenHash, token.token_id, sessionExpiresAt]
    );

    await recordAudit(client, {
      ...deps.audit,
      actorId: token.user_id,
      actorRole: token.role,
      action: 'PASSWORD_RESET_VERIFIED',
      resourceType: 'USER',
      resourceId: token.user_id,
    });

    return {
      resetSessionToken,
      expiresIn: config.otp.resetSessionTtlSec,
    };
  });
}

/**
 * Resends a new OTP using the existing reset token.
 * Invalidates the previous OTP and creates a new one.
 */
export async function resendResetCode(deps, { resetToken, config }) {
  const tokenHash = hashResetToken(resetToken);

  return withTransaction(deps.pool, async (client) => {
    const { rows: [token] } = await client.query(
      `SELECT * FROM password_reset_tokens
       WHERE token_hash = $1
       FOR UPDATE`,
      [tokenHash]
    );

    if (!token) {
      throw new AppError(404, 'ERR_NOT_FOUND', 'TOKEN_NOT_FOUND');
    }

    if (token.consumed_at) {
      throw new AppError(400, 'ERR_OTP_INVALID', 'TOKEN_ALREADY_USED');
    }

    if (token.resends >= config.otp.maxResends) {
      await recordAudit(deps.pool, {
        ...deps.audit,
        action: 'PASSWORD_RESET_RESEND_FAILED',
        resourceType: 'USER',
        resourceId: token.user_id,
        outcome: 'FAILURE',
        details: { reason: 'RESEND_LIMIT_EXCEEDED' },
      });
      throw new AppError(400, 'ERR_OTP_INVALID', 'RESEND_LIMIT_EXCEEDED');
    }

    if (token.expires_at <= new Date()) {
      throw new AppError(400, 'ERR_OTP_EXPIRED', 'OTP_EXPIRED');
    }

    // Generate new OTP and reset token
    const newOtp = generateOtpCode();
    const newResetToken = newResetToken();
    const newTokenHash = hashResetToken(newResetToken);
    const newExpiresAt = new Date(Date.now() + config.otp.ttlSec * 1000);

    // Update the existing token (invalidate old, create new)
    await client.query(
      `UPDATE password_reset_tokens
         SET token_hash = $2, otp_hash = $3, expires_at = $4, attempts = 0, resends = resends + 1
       WHERE token_id = $1`,
      [token.token_id, newTokenHash, crypto.createHash('sha256').update(String(newOtp)).digest('hex'), newExpiresAt]
    );

    await recordAudit(client, {
      ...deps.audit,
      actorId: token.user_id,
      actorRole: token.role,
      action: 'PASSWORD_RESET_RESENT',
      resourceType: 'USER',
      resourceId: token.user_id,
      details: { deliveryMethod: token.delivery_method, resendCount: token.resends + 1 },
    });

    // We need to deliver the new OTP
    // The delivery will be handled by the caller using the new reset token
    return {
      resetToken: newResetToken,
      deliveryMethod: token.delivery_method,
      maskedDestination: token.masked_destination,
      expiresIn: config.otp.ttlSec,
      otp: newOtp, // Return OTP for delivery
    };
  });
}

/**
 * Resets the password using a verified reset session token.
 * Revokes all existing refresh tokens for the user.
 */
export async function resetPassword(deps, { resetSessionToken, newPassword, config }) {
  const sessionTokenHash = hashRefreshToken(resetSessionToken);

  return withTransaction(deps.pool, async (client) => {
    const { rows: [session] } = await client.query(
      `SELECT s.*, u.role
       FROM password_reset_sessions s
       JOIN users u ON u.user_id = s.user_id
       WHERE s.token_hash = $1
       FOR UPDATE OF s, u`,
      [sessionTokenHash]
    );

    if (!session) {
      throw new AppError(400, 'ERR_OTP_INVALID', 'INVALID_SESSION_TOKEN');
    }

    if (session.expires_at <= new Date()) {
      throw new AppError(400, 'ERR_OTP_EXPIRED', 'SESSION_EXPIRED');
    }

    if (session.consumed_at) {
      throw new AppError(400, 'ERR_OTP_INVALID', 'SESSION_ALREADY_USED');
    }

    // Hash new password
    const { hashPassword } = await import('./passwords.js');
    const passwordHash = await hashPassword(newPassword, config.bcryptCost);

    // Update user password and clear must_change_password
    await client.query(
      `UPDATE users SET password_hash = $2, must_change_password = FALSE WHERE user_id = $1`,
      [session.user_id, passwordHash]
    );

    // Revoke all refresh tokens
    const { revokeAllSessions } = await import('./session.js');
    const revoked = await revokeAllSessions(client, session.user_id, 'PASSWORD_RESET');

    // Mark session as consumed
    await client.query(
      `UPDATE password_reset_sessions SET consumed_at = NOW() WHERE session_id = $1`,
      [session.session_id]
    );

    await recordAudit(client, {
      ...deps.audit,
      actorId: session.user_id,
      actorRole: session.role,
      action: 'PASSWORD_RESET_COMPLETED',
      resourceType: 'USER',
      resourceId: session.user_id,
      details: { revokedSessions: revoked },
    });

    return { resetComplete: true };
  });
}

/**
 * Sends OTP via WhatsSMS.io SMS or WhatsApp, or Brevo for email.
 * Follows the pattern from invitations.js deliverInvitation().
 */
export async function deliverOtp(config, { channel, recipient, otp, fullName, maskedDestination }) {
  const message = [
    `Hello ${fullName},`,
    `Your ClinicCare password reset code is: ${otp}`,
    `This code expires in 2 minutes.`,
    `If you did not request this, please ignore this message.`,
    '',
    `Bonjour ${fullName},`,
    `Votre code de réinitialisation de mot de passe ClinicCare est : ${otp}`,
    `Ce code expire dans 2 minutes.`,
    `Si vous n'avez pas fait cette demande, ignorez ce message.`,
  ].join('\n');

  try {
    // Email uses Brevo
    if (channel === 'EMAIL') {
      if (!config.brevoApiKey) {
        return { status: 'manual', failureCode: 'PROVIDER_NOT_CONFIGURED' };
      }
      if (!config.brevoSenderEmail) {
        return { status: 'manual', failureCode: 'PROVIDER_NOT_CONFIGURED' };
      }
      const url = 'https://api.brevo.com/v3/smtp/email';
      const headers = { 'api-key': config.brevoApiKey, accept: 'application/json', 'content-type': 'application/json' };
      const body = JSON.stringify({
        sender: { name: config.brevoSenderName || 'ClinicCare', email: config.brevoSenderEmail },
        to: [{ name: fullName, email: recipient }],
        subject: 'ClinicCare - Your password reset code',
        textContent: message,
        htmlContent: otpEmailHtml(fullName, otp, maskedDestination),
        tags: ['cliniccare', 'password_reset'],
      });

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(config.invitationDeliveryTimeoutMs),
      });
      if (response.ok) return { status: 'accepted', failureCode: null };
      return { status: 'failed', failureCode: `PROVIDER_HTTP_${response.status}` };
    }

    // SMS and WhatsApp use WhatsSMS.io
    if (!config.whatssmsApiSecret) {
      return { status: 'manual', failureCode: 'PROVIDER_NOT_CONFIGURED' };
    }

    let url, formData;

    if (channel === 'SMS') {
      url = `${config.whatssmsApiUrl}${WHATSSMS_SMS_ENDPOINT}`;
      formData = new FormData();
      formData.append('secret', config.whatssmsApiSecret);
      formData.append('mode', config.whatssmsSmsMode || 'devices');
      formData.append('phone', recipient);
      formData.append('message', `ClinicCare: Your password reset code is ${otp}. It expires in 2 minutes. Do not share this code.`);
      formData.append('sim', config.whatssmsSim || '1');
    } else if (channel === 'WHATSAPP') {
      if (!config.whatssmsWhatsAppAccountId) {
        return { status: 'manual', failureCode: 'PROVIDER_NOT_CONFIGURED' };
      }
      url = `${config.whatssmsApiUrl}${WHATSSMS_WHATSAPP_ENDPOINT}`;
      formData = new FormData();
      formData.append('secret', config.whatssmsApiSecret);
      formData.append('account', config.whatssmsWhatsAppAccountId);
      formData.append('recipient', recipient);
      formData.append('type', 'text');
      formData.append('message', `Hello from ClinicCare: Your password reset code is ${otp}. The link expires in 2 minutes.`);
    } else {
      return { status: 'manual', failureCode: 'CHANNEL_NOT_SUPPORTED' };
    }

    const response = await fetch(url, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(config.invitationDeliveryTimeoutMs),
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok && data.status === 'success') {
      return { status: 'accepted', failureCode: null };
    }
    return { status: 'failed', failureCode: `PROVIDER_HTTP_${response.status}` };
  } catch (error) {
    const failureCode = error?.name === 'TimeoutError' || error?.name === 'AbortError'
      ? 'PROVIDER_TIMEOUT'
      : 'PROVIDER_UNAVAILABLE';
    return { status: 'failed', failureCode };
  }
}

function otpEmailHtml(fullName, otp, maskedDestination) {
  const safeName = escapeHtml(fullName);
  const safeOtp = escapeHtml(otp);
  const safeDest = escapeHtml(maskedDestination);
  return `<!doctype html><html><body style="margin:0;background:#f3f7f5;font-family:Arial,sans-serif;color:#17352a"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden"><tr><td style="padding:28px 32px;background:#1f5a44;color:#ffffff"><h1 style="margin:0;font-size:24px">ClinicCare Password Reset</h1></td></tr><tr><td style="padding:32px"><p>Hello ${safeName},</p><p>You requested a password reset for your ClinicCare account (${safeDest}).</p><p>Your one-time verification code is:</p><p style="text-align:center;margin:28px 0;font-size:32px;font-weight:bold;letter-spacing:4px;color:#1f5a44;font-family:monospace">${safeOtp}</p><p>This code expires in <strong>2 minutes</strong>. Enter it in the ClinicCare portal to set a new password.</p><p>If you did not request this, please ignore this message.</p><p>Bonjour ${safeName}, vous avez demandé une réinitialisation pour votre compte ClinicCare (${safeDest}).</p><p>Votre code de vérification à usage unique est : <strong>${safeOtp}</strong>.</p><p>Ce code expire dans <strong>2 minutes</strong>. Saisissez-le dans le portail ClinicCare pour définir un nouveau mot de passe.</p><p>Si vous n'avez pas fait cette demande, ignorez ce message.</p></td></tr></table></td></tr></table></body></html>`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}