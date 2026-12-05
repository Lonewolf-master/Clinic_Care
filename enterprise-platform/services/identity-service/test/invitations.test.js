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

  it('sends welcome email HTML directly through Brevo', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await deliverInvitation({
      brevoApiKey: 'test-brevo-key',
      brevoSenderEmail: 'noreply@clinic.example',
      brevoSenderName: 'ClinicCare',
      invitationDeliveryTimeoutMs: 5000,
    }, invitation);

    expect(result).toEqual({ status: 'accepted', failureCode: null });
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.brevo.com/v3/smtp/email');
    expect(fetchMock.mock.calls[0][1].headers['api-key']).toBe('test-brevo-key');
    const payload = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(payload.sender).toEqual({ name: 'ClinicCare', email: 'noreply@clinic.example' });
    expect(payload.htmlContent).toContain('Welcome to ClinicCare');
    expect(payload.htmlContent).toContain(invitation.activationUrl);
  });

  it('keeps SMS manual until a Brevo SMS sender is configured', async () => {
    const result = await deliverInvitation({
      brevoApiKey: 'test-brevo-key',
      brevoSmsSender: '',
      invitationDeliveryTimeoutMs: 5000,
    }, { ...invitation, channel: 'SMS', recipient: '+237652422909' });

    expect(result).toMatchObject({
      status: 'manual',
      failureCode: 'PROVIDER_NOT_CONFIGURED',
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
