import { afterEach, describe, expect, it, vi } from 'vitest';
import { deliverInvitation } from '../src/users/invitations.js';

const invitation = {
  channel: 'EMAIL',
  recipient: 'staff@example.org',
  activationUrl: 'https://clinic.example/activate?token=one-time-token',
  fullName: 'Clinic Staff',
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('invitation delivery', () => {
  it('returns a manual-link status when delivery is not configured', async () => {
    const result = await deliverInvitation({ invitationDeliveryUrl: '' }, invitation);

    expect(result).toMatchObject({
      status: 'manual',
      failureCode: 'PROVIDER_NOT_CONFIGURED',
      activationUrl: invitation.activationUrl,
    });
  });

  it('reports provider acceptance without returning a manual link', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 202 }));
    vi.stubGlobal('fetch', fetchMock);
    const config = {
      invitationDeliveryUrl: 'https://delivery.example/messages',
      invitationDeliveryToken: 'test-token-value',
      invitationDeliveryTimeoutMs: 5000,
    };

    const result = await deliverInvitation(config, invitation);

    expect(result).toEqual({ status: 'accepted', failureCode: null });
    expect(fetchMock).toHaveBeenCalledWith(config.invitationDeliveryUrl, expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ Authorization: 'Bearer test-token-value' }),
      signal: expect.any(AbortSignal),
    }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      channel: 'EMAIL',
      recipient: 'staff@example.org',
    });
  });

  it('returns an explicit failure and keeps the manual link when the provider rejects delivery', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503 })));
    const result = await deliverInvitation({
      invitationDeliveryUrl: 'https://delivery.example/messages',
      invitationDeliveryToken: 'test-token-value',
      invitationDeliveryTimeoutMs: 5000,
    }, invitation);

    expect(result).toMatchObject({
      status: 'failed',
      failureCode: 'PROVIDER_HTTP_503',
      activationUrl: invitation.activationUrl,
    });
  });

  it('reports network errors with a manual-link fallback', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('network unavailable'); }));
    const result = await deliverInvitation({
      invitationDeliveryUrl: 'https://delivery.example/messages',
      invitationDeliveryToken: 'test-token-value',
      invitationDeliveryTimeoutMs: 5000,
    }, invitation);

    expect(result).toMatchObject({
      status: 'failed',
      failureCode: 'PROVIDER_UNAVAILABLE',
      activationUrl: invitation.activationUrl,
    });
  });
});
