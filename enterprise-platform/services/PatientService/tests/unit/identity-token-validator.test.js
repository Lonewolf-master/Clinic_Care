import { describe, expect, it, vi } from 'vitest';
import { createIdentityTokenValidator } from '../../src/adapters/identity-token-validator.js';

describe('IdentityService token status validation', () => {
  it('calls the private validation endpoint and returns its active state', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      async json() { return { data: { active: false } }; }
    }));
    const validate = createIdentityTokenValidator({
      identityServiceUrl: 'http://identity-service:3002/',
      internalServiceToken: 'internal-secret',
      fetchImpl
    });

    await expect(validate('staff-access-token')).resolves.toBe(false);
    expect(fetchImpl).toHaveBeenCalledWith('http://identity-service:3002/api/v1/internal/auth/validate', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({
        'x-internal-token': 'internal-secret',
        'x-service-name': 'patient-service'
      }),
      body: JSON.stringify({ token: 'staff-access-token' })
    }));
  });

  it('fails closed as unavailable when IdentityService cannot be reached', async () => {
    const validate = createIdentityTokenValidator({
      identityServiceUrl: 'http://identity-service:3002',
      internalServiceToken: 'internal-secret',
      fetchImpl: vi.fn(async () => { throw new Error('connection refused'); })
    });

    await expect(validate('staff-access-token')).rejects.toMatchObject({ code: 'ERR_SERVICE_UNAVAILABLE', status: 503 });
  });
});
