import express from 'express';
import { auditContext } from '../audit/records.js';
import { authenticate } from '../auth/authenticate.js';
import { changePassword, login, logout, refresh } from '../auth/session.js';
import { sendSuccess } from '../http/envelope.js';
import { asyncHandler } from '../http/errors.js';

/** /api/v1/auth/* — INT-IDN-01..03 and derived auth routes (api.md). */
export function authRoutes(deps) {
  const router = express.Router();

  router.post('/login', asyncHandler(async (req, res) => sendSuccess(req, res, await login(deps, req.body, auditContext(req)))));

  router.post('/refresh', asyncHandler(async (req, res) => sendSuccess(req, res, await refresh(deps, req.body, auditContext(req)))));

  router.post('/logout', authenticate(deps, { allowPasswordChange: true }), asyncHandler(async (req, res) =>
    sendSuccess(req, res, await logout(deps, req.body, req.user, auditContext(req)))));

  router.post('/change-password', authenticate(deps, { allowPasswordChange: true }), asyncHandler(async (req, res) =>
    sendSuccess(req, res, await changePassword(deps, req.body, req.user, auditContext(req)))));

  // Public signing keys for the gateway and services (SRS §6.2). Plain JWKS, not wrapped in the envelope,
  // so standard JWT libraries (jose createRemoteJWKSet) can read it directly.
  router.get('/jwks', (_req, res) => res.set('Cache-Control', 'public, max-age=300').json(deps.keys.jwks));

  return router;
}
