import express from 'express';
import { auditContext } from '../audit/records.js';
import { authenticate } from '../auth/authenticate.js';
import { changePassword, login, logout, refresh, setupMfa, switchRole, verifyMfa } from '../auth/session.js';
import { requestPasswordReset, verifyResetCode, resetPassword, resendResetCode } from '../auth/password-reset.js';
import { sendSuccess } from '../http/envelope.js';
import { asyncHandler, FieldErrors } from '../http/errors.js';
import { activateInvitation } from '../users/invitations.js';
import { getUser } from '../users/service.js';

/** /api/v1/auth/* — INT-IDN-01..03 and derived auth routes (api.md). */
export function authRoutes(deps) {
  const router = express.Router();
  const validateRecoveryRequest = (body, fields) => {
    const errors = new FieldErrors();
    for (const field of fields) {
      if (typeof body?.[field] !== 'string' || !body[field].trim()) errors.add(field, 'REQUIRED');
    }
    errors.throwIfAny();
  };

  router.post('/login', asyncHandler(async (req, res) => sendSuccess(req, res, await login(deps, req.body, auditContext(req)))));

  router.post('/activate', asyncHandler(async (req, res) =>
    sendSuccess(req, res, await activateInvitation(deps, req.body, auditContext(req)))));

  router.get('/me', authenticate(deps), asyncHandler(async (req, res) =>
    sendSuccess(req, res, {
      user: { ...await getUser(deps, req.user.userId), activeRole: req.user.activeRole },
    })));

  router.post('/switch-role', authenticate(deps), asyncHandler(async (req, res) =>
    sendSuccess(req, res, await switchRole(deps, req.body, req.user))));

  router.post('/refresh', asyncHandler(async (req, res) => sendSuccess(req, res, await refresh(deps, req.body, auditContext(req)))));

  // FR-IDN-04 (OD-02): second step of an Admin login; the body carries the challenge token from /login.
  router.post('/mfa/setup', asyncHandler(async (req, res) => sendSuccess(req, res, await setupMfa(deps, req.body, auditContext(req)))));
  router.post('/mfa/verify', asyncHandler(async (req, res) => sendSuccess(req, res, await verifyMfa(deps, req.body, auditContext(req)))));

  router.post('/logout', authenticate(deps, { allowPasswordChange: true }), asyncHandler(async (req, res) =>
    sendSuccess(req, res, await logout(deps, req.body, req.user, auditContext(req)))));

  router.post('/change-password', authenticate(deps, { allowPasswordChange: true }), asyncHandler(async (req, res) =>
    sendSuccess(req, res, await changePassword(deps, req.body, req.user, auditContext(req)))));

  // /api/v1/auth/forgot-password — public: request OTP via EMAIL/SMS (OD-11: WhatsApp not approved)
  router.post('/forgot-password', asyncHandler(async (req, res) => {
    validateRecoveryRequest(req.body, ['identifier', 'deliveryMethod']);
    if (!['EMAIL', 'SMS'].includes(req.body.deliveryMethod)) {
      const errors = new FieldErrors();
      errors.add('deliveryMethod', 'INVALID_VALUE');
      errors.throwIfAny();
    }
    return sendSuccess(req, res, await requestPasswordReset(deps, req.body, auditContext(req)));
  }));

  // /api/v1/auth/verify-reset-code — public: verify 6-digit OTP, return reset session token
  router.post('/verify-reset-code', asyncHandler(async (req, res) => {
    validateRecoveryRequest(req.body, ['challengeId', 'code']);
    if (!/^\d{6}$/.test(req.body.code)) {
      const errors = new FieldErrors();
      errors.add('code', 'INVALID_VALUE');
      errors.throwIfAny();
    }
    return sendSuccess(req, res, await verifyResetCode(deps, req.body, auditContext(req)));
  }));

  // /api/v1/auth/reset-password — public: set new password with session token, revokes all refresh tokens
  router.post('/reset-password', asyncHandler(async (req, res) => {
    validateRecoveryRequest(req.body, ['resetSessionToken', 'newPassword']);
    return sendSuccess(req, res, await resetPassword(deps, req.body, auditContext(req)));
  }));

  // /api/v1/auth/resend-reset-code — public: resend OTP, max 3 resends per resetToken
  router.post('/resend-reset-code', asyncHandler(async (req, res) => {
    validateRecoveryRequest(req.body, ['challengeId']);
    return sendSuccess(req, res, await resendResetCode(deps, req.body, auditContext(req)));
  }));

  // Public signing keys for the gateway and services (SRS §6.2). Plain JWKS, not wrapped in the envelope,
  // so standard JWT libraries (jose createRemoteJWKSet) can read it directly.
  router.get('/jwks', (_req, res) => res.set('Cache-Control', 'public, max-age=300').json(deps.keys.jwks));

  return router;
}
