import { createHash, createPublicKey, randomBytes, randomUUID } from 'node:crypto';
import { SignJWT, calculateJwkThumbprint, exportJWK, generateKeyPair, importPKCS8, jwtVerify } from 'jose';

export const ROLES = Object.freeze(['DOCTOR', 'NURSE', 'LABORATORY', 'PHARMACY', 'CASHIER', 'ADMIN']);

/** Scope of the restricted token issued while mustChangePassword is set (SRS-SEC-09). */
export const PASSWORD_CHANGE_SCOPE = 'password_change';
/** Between the password step and the MFA code step (FR-IDN-04). Only accepted by /auth/mfa/*. */
export const MFA_CHALLENGE_SCOPE = 'mfa_challenge';

/**
 * Signing keys (NFR-SEC-01). RS256 (default): JWT_PRIVATE_KEY (PKCS#8 PEM); the public half is
 * published at /api/v1/auth/jwks so the gateway and services verify without a shared secret.
 * With no key outside production, a temporary key pair is generated: tokens then stop verifying
 * after a restart. HS256: JWT_SECRET (≥ 256 bits) and an empty JWKS.
 */
export async function createKeyStore(jwtConfig, { nodeEnv, logger }) {
  if (jwtConfig.alg === 'HS256') {
    const secret = new TextEncoder().encode(jwtConfig.secret);
    return { alg: 'HS256', kid: null, signKey: secret, verifyKey: secret, jwks: { keys: [] } };
  }
  let privateKey;
  let publicKey;
  if (jwtConfig.privateKey) {
    privateKey = await importPKCS8(jwtConfig.privateKey, 'RS256', { extractable: true });
    publicKey = createPublicKey(jwtConfig.privateKey);
  } else {
    if (nodeEnv === 'production') throw new Error('JWT_PRIVATE_KEY is required in production (RS256)');
    ({ privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true, modulusLength: 2048 }));
    logger?.warn('JWT_PRIVATE_KEY not set: using a temporary RS256 key; tokens will not survive a restart');
  }
  const jwk = await exportJWK(publicKey);
  const kid = jwtConfig.keyId || (await calculateJwkThumbprint(jwk));
  return {
    alg: 'RS256',
    kid,
    signKey: privateKey,
    verifyKey: publicKey,
    jwks: { keys: [{ ...jwk, kid, alg: 'RS256', use: 'sig' }] },
  };
}

/**
 * Access token claims (integrations.md §2): sub, username, role, iat, exp, plus iss and jti.
 * A password-change token carries `scope` and NO role, so every other service rejects it.
 */
export async function signAccessToken(keys, { issuer, audience, ttlSec }, user, { restricted = false, scope = null, activeRole = null } = {}) {
  const claims = { username: user.username };
  if (scope) claims.scope = scope;
  else if (restricted) claims.scope = PASSWORD_CHANGE_SCOPE;
  else {
    claims.role = activeRole ?? user.role;
    claims.roles = user.roles?.length ? user.roles : [user.role];
    claims.permissions = user.permissions ?? [];
    claims.deniedPermissions = user.denied_permissions ?? user.deniedPermissions ?? [];
  }
  return new SignJWT(claims)
    .setProtectedHeader({ alg: keys.alg, ...(keys.kid ? { kid: keys.kid } : {}), typ: 'JWT' })
    .setSubject(user.user_id)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(`${ttlSec}s`)
    .setJti(randomUUID())
    .sign(keys.signKey);
}

export async function verifyAccessToken(keys, { issuer, audience }, token) {
  const { payload } = await jwtVerify(token, keys.verifyKey, { algorithms: [keys.alg], issuer, audience });
  return payload;
}

/** Opaque refresh token: 256 random bits. Only its SHA-256 hash is stored (data-integrity.md §3). */
export const newRefreshToken = () => randomBytes(32).toString('base64url');
export const hashRefreshToken = (token) => createHash('sha256').update(token).digest('hex');
export const newInvitationToken = () => randomBytes(32).toString('base64url');
export const hashInvitationToken = (token) => createHash('sha256').update(token).digest('hex');
