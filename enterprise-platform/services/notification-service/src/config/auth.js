import { URL } from 'node:url';

/** Roles allowed on GET /api/v1/notifications, the monitoring view (openapi "Auth"). Identity issues them in capitals. */
export const NOTIFICATION_ADMIN_ROLES = Object.freeze(['ADMIN']);

/**
 * Access-token verification settings, read with the same names the other services use
 * (docker-compose.yml: JWKS_URL, JWT_ISSUER). Fails closed: without them the service does not start.
 *   JWKS_URL        identity-svc /api/v1/auth/jwks (required)
 *   JWT_ISSUER      expected `iss` (required)
 *   JWT_AUDIENCE    expected `aud`; checked only when set, because identity tokens carry no `aud`
 *   JWT_ROLE_CLAIM  claim holding the role list (default `roles`, as identity issues it)
 *   INTERNAL_SERVICE_TOKEN  shared token for POST /internal/events; when unset every internal call is refused
 */
export function loadAuthConfig(env = process.env) {
  const jwksUrl = env.JWKS_URL?.trim();
  const issuer = env.JWT_ISSUER?.trim();
  const missing = [!jwksUrl && 'JWKS_URL', !issuer && 'JWT_ISSUER'].filter(Boolean);
  if (missing.length) throw new Error(`Missing required environment variables: ${missing.join(', ')}`);

  let url;
  try {
    url = new URL(jwksUrl);
  } catch {
    throw new Error('JWKS_URL must be a valid URL');
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('JWKS_URL must use http or https');

  return Object.freeze({
    jwksUrl: url.href,
    jwtIssuer: issuer,
    jwtAudience: env.JWT_AUDIENCE?.trim() || undefined,
    jwtRoleClaim: env.JWT_ROLE_CLAIM?.trim() || 'roles',
    internalToken: env.INTERNAL_SERVICE_TOKEN?.trim() || undefined,
  });
}
