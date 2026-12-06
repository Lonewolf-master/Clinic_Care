import { recordAudit } from '../audit/records.js';
import { hashPassword, passwordProblem } from '../auth/passwords.js';
import { hashInvitationToken, newInvitationToken } from '../auth/tokens.js';
import { withTransaction } from '../db/pool.js';
import { AppError, FieldErrors } from '../http/errors.js';

const INVITATION_TTL_HOURS = 24;
const WHATSSMS_SMS_ENDPOINT = '/send/sms';
const WHATSSMS_WHATSAPP_ENDPOINT = '/send/whatsapp';
const WHATSSMS_OTP_ENDPOINT = '/send/otp';

export function newInvitation() {
  const token = newInvitationToken();
  return { token, tokenHash: hashInvitationToken(token) };
}

export function invitationUrl(baseUrl, token) {
  if (!baseUrl) throw new AppError(503, 'ERR_SERVICE_UNAVAILABLE', 'NOT_READY');
  const url = new URL('/activate', baseUrl);
  url.searchParams.set('token', token);
  return url.toString();
}

export async function persistInvitation(client, { userId, tokenHash, channel, actorId }) {
  await client.query(
    `UPDATE user_invitations
        SET revoked_at = NOW()
      WHERE user_id = $1 AND consumed_at IS NULL AND revoked_at IS NULL`,
    [userId],
  );
  const { rows: [invitation] } = await client.query(
    `INSERT INTO user_invitations
       (user_id, token_hash, delivery_channel, expires_at, created_by)
     VALUES ($1, $2, $3, NOW() + INTERVAL '24 hours', $4)
     RETURNING expires_at`,
    [userId, tokenHash, channel, actorId],
  );
  return invitation;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function welcomeEmailHtml(fullName, activationUrl) {
  const safeName = escapeHtml(fullName);
  const safeUrl = escapeHtml(activationUrl);
  return `<!doctype html><html><body style="margin:0;background:#f3f7f5;font-family:Arial,sans-serif;color:#17352a"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden"><tr><td style="padding:28px 32px;background:#1f5a44;color:#ffffff"><h1 style="margin:0;font-size:24px">Welcome to ClinicCare</h1></td></tr><tr><td style="padding:32px"><p>Hello ${safeName},</p><p>Santé Plus Polyclinic has created your ClinicCare staff account. ClinicCare supports secure patient care, appointments, laboratory, pharmacy, billing, maternity and reporting workflows.</p><p>Activate your account and create your password using the secure link below:</p><p style="margin:28px 0"><a href="${safeUrl}" style="display:inline-block;padding:13px 22px;background:#1f5a44;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold">Set up my password</a></p><p>This one-time link expires ${INVITATION_TTL_HOURS} hours after issuance. If you did not expect this account, do not open the link and contact the clinic administrator.</p><p>Bonjour ${safeName}, votre compte ClinicCare est prêt. Utilisez le lien ci-dessus pour créer votre mot de passe dans les ${INVITATION_TTL_HOURS} heures.</p></td></tr></table></td></tr></table></body></html>`;
}

/**
 * Build WhatsSMS SMS content for account activation invitation
 */
function buildSmsContent(fullName, activationUrl) {
  return `ClinicCare: Hello ${fullName}. Set your password with this one-time link: ${activationUrl}. It expires in ${INVITATION_TTL_HOURS} hours.`;
}

/**
 * Build WhatsApp content for account activation invitation
 */
function buildWhatsAppContent(fullName, activationUrl) {
  return `Hello from ClinicCare: Your account is ready. Set your password using this link: ${activationUrl}. The link expires in ${INVITATION_TTL_HOURS} hours.`;
}

/**
 * Send SMS via WhatsSMS.io API
 */
async function sendWhatsSmsSms(config, { recipient, content }) {
  if (!config.whatssmsApiSecret) {
    return { status: 'manual', failureCode: 'PROVIDER_NOT_CONFIGURED' };
  }

  const url = `${config.whatssmsApiUrl}${WHATSSMS_SMS_ENDPOINT}`;
  const formData = new FormData();
  formData.append('secret', config.whatssmsApiSecret);
  formData.append('mode', config.whatssmsSmsMode);
  formData.append('phone', recipient);
  formData.append('message', content);
  formData.append('sim', config.whatssmsSim);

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
}

/**
 * Send WhatsApp message via WhatsSMS.io API
 */
async function sendWhatsSmsWhatsApp(config, { recipient, content }) {
  if (!config.whatssmsApiSecret || !config.whatssmsWhatsAppAccountId) {
    return { status: 'manual', failureCode: 'PROVIDER_NOT_CONFIGURED' };
  }

  const url = `${config.whatssmsApiUrl}${WHATSSMS_WHATSAPP_ENDPOINT}`;
  const formData = new FormData();
  formData.append('secret', config.whatssmsApiSecret);
  formData.append('account', config.whatssmsWhatsAppAccountId);
  formData.append('recipient', recipient);
  formData.append('type', 'text');
  formData.append('message', content);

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
}

/**
 * Send OTP via WhatsSMS.io API (for future MFA/password reset use)
 */
async function sendWhatsSmsOtp(config, { recipient, channel, message, expire }) {
  if (!config.whatssmsApiSecret) {
    return { status: 'manual', failureCode: 'PROVIDER_NOT_CONFIGURED' };
  }

  const type = channel === 'WHATSAPP' ? 'whatsapp' : 'sms';
  const url = `${config.whatssmsApiUrl}${WHATSSMS_OTP_ENDPOINT}`;
  const formData = new FormData();
  formData.append('secret', config.whatssmsApiSecret);
  formData.append('type', type);
  formData.append('message', message);
  formData.append('phone', recipient);
  formData.append('expire', String(expire || 300));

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
}

export async function deliverInvitation(config, { channel, recipient, activationUrl, fullName }) {
  const message = [
    `Hello ${fullName},`,
    'Your ClinicCare account is ready. Set your password using this one-time link:',
    activationUrl,
    `The link expires ${INVITATION_TTL_HOURS} hours after it was issued and does not renew when opened or refreshed.`,
    '',
    `Bonjour ${fullName},`,
    'Votre compte ClinicCare est prêt. Définissez votre mot de passe avec ce lien à usage unique :',
    activationUrl,
    `Ce lien expire ${INVITATION_TTL_HOURS} heures après son émission et ne se renouvelle pas à son ouverture ou actualisation.`,
  ].join('\n');

  try {
    let result;

    if (channel === 'EMAIL') {
      // Email still uses Brevo (or fallback)
      if (config.brevoApiKey) {
        if (!config.brevoSenderEmail) {
          return { status: 'manual', failureCode: 'PROVIDER_NOT_CONFIGURED', activationUrl };
        }
        const url = 'https://api.brevo.com/v3/smtp/email';
        const headers = { 'api-key': config.brevoApiKey, accept: 'application/json', 'content-type': 'application/json' };
        const body = JSON.stringify({
          sender: { name: config.brevoSenderName || 'ClinicCare', email: config.brevoSenderEmail },
          to: [{ name: fullName, email: recipient }],
          subject: 'Welcome to ClinicCare - Set up your password',
          textContent: message,
          htmlContent: welcomeEmailHtml(fullName, activationUrl),
          tags: ['cliniccare', 'account_activation'],
        });
        const response = await fetch(url, {
          method: 'POST',
          headers,
          body,
          signal: AbortSignal.timeout(config.invitationDeliveryTimeoutMs),
        });
        if (response.ok) return { status: 'accepted', failureCode: null };
        result = { status: 'failed', failureCode: `PROVIDER_HTTP_${response.status}`, activationUrl };
      } else if (config.invitationDeliveryUrl) {
        const url = config.invitationDeliveryUrl;
        const headers = {
          Authorization: `Bearer ${config.invitationDeliveryToken}`,
          'Content-Type': 'application/json',
        };
        const body = JSON.stringify({ channel, recipient, subject: 'ClinicCare account activation / Activation du compte ClinicCare', message });
        const response = await fetch(url, {
          method: 'POST',
          headers,
          body,
          signal: AbortSignal.timeout(config.invitationDeliveryTimeoutMs),
        });
        if (response.ok) return { status: 'accepted', failureCode: null };
        result = { status: 'failed', failureCode: `PROVIDER_HTTP_${response.status}`, activationUrl };
      } else {
        return { status: 'manual', failureCode: 'PROVIDER_NOT_CONFIGURED', activationUrl };
      }
    } else if (channel === 'SMS') {
      // SMS now uses WhatsSMS.io
      const content = buildSmsContent(fullName, activationUrl);
      const smsResult = await sendWhatsSmsSms(config, { recipient, content });
      result = { ...smsResult, activationUrl };
    } else if (channel === 'WHATSAPP') {
      // WhatsApp now uses WhatsSMS.io
      const content = buildWhatsAppContent(fullName, activationUrl);
      const waResult = await sendWhatsSmsWhatsApp(config, { recipient, content });
      result = { ...waResult, activationUrl };
    } else {
      return { status: 'manual', failureCode: 'CHANNEL_NOT_SUPPORTED', activationUrl };
    }

    return result;
  } catch (error) {
    const failureCode = error?.name === 'TimeoutError' || error?.name === 'AbortError'
      ? 'PROVIDER_TIMEOUT'
      : 'PROVIDER_UNAVAILABLE';
    return { status: 'failed', failureCode, activationUrl };
  }
}

export async function activateInvitation({ pool, config }, body, audit) {
  const errors = new FieldErrors();
  if (typeof body?.token !== 'string' || !body.token) errors.add('token', 'REQUIRED');
  const passwordIssue = passwordProblem(body?.password);
  if (passwordIssue) errors.add('password', passwordIssue);
  errors.throwIfAny();

  const passwordHash = await hashPassword(body.password, config.bcryptCost);
  const activated = await withTransaction(pool, async (client) => {
    const { rows: [invitation] } = await client.query(
      `SELECT i.user_id, i.expires_at, i.consumed_at, i.revoked_at,
              u.role, u.activated_at, u.is_active
         FROM user_invitations i
         JOIN users u ON u.user_id = i.user_id
        WHERE i.token_hash = $1
        FOR UPDATE OF i, u`,
      [hashInvitationToken(body.token)],
    );
    if (!invitation || invitation.consumed_at || invitation.revoked_at
      || invitation.expires_at <= new Date() || invitation.activated_at || invitation.is_active) {
      return null;
    }

    await client.query(
      `UPDATE users
          SET password_hash = $2, activated_at = NOW(), is_active = TRUE, must_change_password = FALSE
        WHERE user_id = $1`,
      [invitation.user_id, passwordHash],
    );
    await client.query(
      'UPDATE user_invitations SET consumed_at = NOW() WHERE token_hash = $1',
      [hashInvitationToken(body.token)],
    );
    await recordAudit(client, {
      ...audit,
      actorId: invitation.user_id,
      actorRole: invitation.role,
      action: 'USER_ACTIVATED',
      resourceType: 'USER',
      resourceId: invitation.user_id,
      details: { activationMethod: 'INVITATION' },
    });
    return { activated: true };
  });

  if (!activated) throw new AppError(410, 'ERR_TOKEN_INVALID', 'INVITATION_INVALID');
  return activated;
}

export async function auditInvitationDelivery(pool, audit, userId, channel, delivery) {
  await recordAudit(pool, {
    ...audit,
    action: delivery.status === 'accepted' ? 'INVITATION_DELIVERY_ACCEPTED' : 'INVITATION_DELIVERY_FAILED',
    resourceType: 'USER',
    resourceId: userId,
    outcome: delivery.status === 'accepted' ? 'SUCCESS' : 'FAILURE',
    details: { channel, status: delivery.status, failureCode: delivery.failureCode },
  });
}

export function invitationResponse({ user, expiresAt, delivery }) {
  return {
    user,
    invitation: {
      deliveryStatus: delivery.status,
      failureCode: delivery.failureCode,
      expiresAt: expiresAt.toISOString(),
      ...(delivery.activationUrl ? { activationUrl: delivery.activationUrl } : {}),
    },
  };
}
