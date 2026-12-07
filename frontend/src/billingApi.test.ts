import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BillingApiError,
  createTariff,
  formatXaf,
  isXafAmount,
  listInvoices,
  recordInvoicePayment,
  type InvoiceDetail,
} from './billingApi';
import { ACCESS_TOKEN_KEY } from './api';

const INVOICE_ID = '11111111-1111-4111-8111-111111111111';
const PATIENT_ID = '22222222-2222-4222-8222-222222222222';
const fetchMock = vi.fn<typeof fetch>();

const invoice: InvoiceDetail = {
  invoiceId: INVOICE_ID,
  invoiceNumber: 'INV-2026-000001',
  patientId: PATIENT_ID,
  status: 'UNPAID',
  subtotalXaf: '7500',
  discountXaf: '0',
  netTotalXaf: '7500',
  amountPaidXaf: '0',
  balanceDueXaf: '7500',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  encounterId: null,
  lineItems: [],
  payments: [],
};

function success(data: unknown, meta: Record<string, unknown> = {}) {
  return new Response(JSON.stringify({
    data,
    meta: { correlationId: '00000000-0000-4000-8000-000000000001', ...meta },
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

function call(index: number) {
  const [input, init] = fetchMock.mock.calls[index];
  return {
    url: new URL(String(input), 'http://localhost'),
    init: init ?? {},
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
    headers: init?.headers as Record<string, string> | undefined,
  };
}

beforeEach(() => {
  sessionStorage.clear();
  sessionStorage.setItem(ACCESS_TOKEN_KEY, 'billing-test-token');
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('billing API client', () => {
  it('keeps patient UUIDs out of invoice-list URLs while using supported filters and bearer auth', async () => {
    fetchMock.mockResolvedValueOnce(success([{
      ...invoice,
      lineItems: undefined,
      payments: undefined,
      encounterId: undefined,
    }], { page: { limit: 25, offset: 0, total: '1' } }));

    const result = await listInvoices({
      status: 'UNPAID',
      limit: 25,
      offset: 0,
    }, 'en');

    expect(call(0).url.pathname).toBe('/api/v1/billing/invoices');
    expect(call(0).url.searchParams.has('patientId')).toBe(false);
    expect(call(0).url.search).not.toContain(PATIENT_ID);
    expect(call(0).url.searchParams.get('status')).toBe('UNPAID');
    expect(call(0).url.searchParams.get('limit')).toBe('25');
    expect(call(0).url.searchParams.get('offset')).toBe('0');
    expect(call(0).headers).toMatchObject({
      Authorization: 'Bearer billing-test-token',
      Accept: 'application/json',
      'Accept-Language': 'en',
    });
    expect(result.data[0].invoiceId).toBe(INVOICE_ID);
    expect(result.meta.page).toEqual({ limit: 25, offset: 0, total: '1' });
  });

  it('reuses an idempotency key after an uncertain network failure without storing request values', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(success({
      invoice,
      payment: {
        paymentId: '33333333-3333-4333-8333-333333333333',
        receiptNumber: 'REC-2026-000001',
        amountXaf: '2500',
        paymentMethod: 'MTN_MOMO',
        externalRef: 'SYNTHETIC-REF-001',
        collectedBy: '44444444-4444-4444-8444-444444444444',
        paidAt: '2026-12-01T11:00:00.000Z',
      },
      receiptHtml: '<!doctype html><html></html>',
      idempotentReplay: true,
    }));
    const body = { amountXaf: '2500', paymentMethod: 'MTN_MOMO' as const, externalRef: 'SYNTHETIC-REF-001' };

    await expect(recordInvoicePayment(INVOICE_ID, body, 'en')).rejects.toMatchObject({
      failure: { code: 'ERR_NETWORK', retryable: true },
    });
    const savedRetry = sessionStorage.getItem('cliniccare.billing.pending-mutations.v1') ?? '';
    expect(savedRetry).not.toContain(body.amountXaf);
    expect(savedRetry).not.toContain(body.externalRef);

    const firstKey = call(0).headers?.['Idempotency-Key'];
    const result = await recordInvoicePayment(INVOICE_ID, body, 'en');
    expect(call(1).headers?.['Idempotency-Key']).toBe(firstKey);
    expect(call(1).body).toEqual(body);
    expect(result.data.payment.receiptNumber).toBe('REC-2026-000001');
    expect(sessionStorage.getItem('cliniccare.billing.pending-mutations.v1')).toBeNull();
  });

  it('explains reconciliation and matching-key cleanup when a successful payment key cannot be cleared', async () => {
    const storageKey = 'cliniccare.billing.pending-mutations.v1';
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => {
        sessionStorage.setItem(storageKey, 'invalid saved retry data');
        return {
          data: {
            invoice,
            payment: {
              paymentId: '33333333-3333-4333-8333-333333333333',
              receiptNumber: 'REC-2026-000001',
              amountXaf: '2500',
              paymentMethod: 'CASH_XAF',
              externalRef: null,
              collectedBy: '44444444-4444-4444-8444-444444444444',
              paidAt: '2026-12-01T11:00:00.000Z',
            },
            receiptHtml: '<!doctype html><html></html>',
            idempotentReplay: false,
          },
          meta: { correlationId: '00000000-0000-4000-8000-000000000001' },
        };
      },
    } as Response);

    const result = await recordInvoicePayment(INVOICE_ID, { amountXaf: '2500', paymentMethod: 'CASH_XAF' }, 'en');

    expect(result.cleanupWarning).toContain('Reconcile the receipt against the invoice payment history');
    expect(result.cleanupWarning).toContain('clear only the matching retry entry');
    expect(result.cleanupWarning).toContain('Do not retry until the payment is reconciled');
    expect(result.cleanupWarning).not.toContain('Refresh the invoice before');
  });

  it('creates a new retry key for a changed request body', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('offline')).mockRejectedValueOnce(new TypeError('offline'));
    await expect(createTariff({
      serviceCode: 'CONSULT-01',
      category: 'CONSULTATION',
      nameEn: 'Consultation',
      nameFr: 'Consultation',
      unitPriceXaf: '7500',
    }, 'en')).rejects.toBeInstanceOf(BillingApiError);
    const firstKey = call(0).headers?.['Idempotency-Key'];

    await expect(createTariff({
      serviceCode: 'CONSULT-01',
      category: 'CONSULTATION',
      nameEn: 'Consultation',
      nameFr: 'Consultation',
      unitPriceXaf: '8000',
    }, 'en')).rejects.toBeInstanceOf(BillingApiError);

    expect(call(1).headers?.['Idempotency-Key']).not.toBe(firstKey);
    expect(call(1).body.unitPriceXaf).toBe('8000');
  });

  it('reuses A’s unresolved key after an A → B → A sequence and clears only completed A', async () => {
    const requestA = {
      serviceCode: 'CONSULT-01',
      category: 'CONSULTATION' as const,
      nameEn: 'Consultation',
      nameFr: 'Consultation',
      unitPriceXaf: '7500',
    };
    const requestB = { ...requestA, serviceCode: 'CONSULT-02', unitPriceXaf: '8000' };
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(success({
        ...requestA,
        isActive: true,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      }));

    await expect(createTariff(requestA, 'en')).rejects.toBeInstanceOf(BillingApiError);
    const keyA = call(0).headers?.['Idempotency-Key'];
    await expect(createTariff(requestB, 'en')).rejects.toBeInstanceOf(BillingApiError);
    const keyB = call(1).headers?.['Idempotency-Key'];

    await createTariff(requestA, 'en');

    expect(keyA).not.toBe(keyB);
    expect(call(2).headers?.['Idempotency-Key']).toBe(keyA);
    const storedRecords = JSON.parse(sessionStorage.getItem('cliniccare.billing.pending-mutations.v1') ?? '{}');
    expect(storedRecords['POST:/api/v1/billing/tariffs']).toEqual([
      expect.objectContaining({ key: keyB }),
    ]);
  });

  it('rejects malformed XAF input and formats amounts without floating point conversion', () => {
    expect(isXafAmount('0')).toBe(true);
    expect(isXafAmount('0', false)).toBe(false);
    expect(isXafAmount('100000000000000000000000')).toBe(false);
    expect(isXafAmount('01')).toBe(false);
    expect(isXafAmount('1.5')).toBe(false);
    expect(isXafAmount('9223372036854775807')).toBe(true);
    expect(isXafAmount('9223372036854775808')).toBe(false);
    expect(formatXaf('9007199254740993', 'en')).toContain('993');
  });

  it('surfaces the service error envelope instead of treating it as success', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      error: { code: 'ERR_FORBIDDEN', message: 'Billing permission is required.' },
      correlationId: 'correlation-test',
    }), { status: 403, headers: { 'Content-Type': 'application/json' } }));

    await expect(listInvoices({ limit: 25, offset: 0 }, 'en')).rejects.toMatchObject({
      failure: { status: 403, code: 'ERR_FORBIDDEN', message: 'Billing permission is required.' },
    });
  });
});
