import { randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';
import { createTokenVerifier } from '../../src/auth/authenticate.js';

export const TEST_JWT_SECRET = 'test-secret-not-for-production';
export const verifyToken = createTokenVerifier({ jwtSecret: TEST_JWT_SECRET });

/** Signs an HS256 token with the proposed claim contract. */
export async function makeToken({
  role,
  sub = randomUUID(),
  name = 'Test User',
  expiresIn = '1h',
  secret = TEST_JWT_SECRET,
  deniedPermissions,
  permissions,
} = {}) {
  return new SignJWT({
    role,
    name,
    ...(deniedPermissions ? { deniedPermissions } : {}),
    ...(permissions ? { permissions } : {}),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(new TextEncoder().encode(secret));
}

export const bearer = async (opts) => `Bearer ${await makeToken(opts)}`;
