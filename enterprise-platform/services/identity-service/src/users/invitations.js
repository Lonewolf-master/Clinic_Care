import { recordAudit } from '../audit/records.js';
import { hashPassword, passwordProblem } from '../auth/passwords.js';
import { hashInvitationToken, newInvitationToken } from '../auth/tokens.js';
import { withTransaction } from '../db/pool.js';
import { AppError, FieldErrors } from '../http/errors.js';

const INVITATION_TTL_HOURS = 24;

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

export async function deliverInvitation(config, { channel, recipient, activationUrl, fullName }) {
  if (!config.invitationDeliveryUrl) {
    return { status: 'manual', failureCode: 'PROVIDER_NOT_CONFIGURED', activationUrl };
  }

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
    const response = await fetch(config.invitationDeliveryUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.invitationDeliveryToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        channel,
        recipient,
        subject: 'ClinicCare account activation / Activation du compte ClinicCare',
        message,
      }),
      signal: AbortSignal.timeout(config.invitationDeliveryTimeoutMs),
    });
    if (response.ok) return { status: 'accepted', failureCode: null };
    return { status: 'failed', failureCode: `PROVIDER_HTTP_${response.status}`, activationUrl };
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
