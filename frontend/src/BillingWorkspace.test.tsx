import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ACCESS_TOKEN_KEY } from './api';
import { BillingWorkspacePage } from './BillingWorkspace';
import type { InvoiceDetail, InvoiceSummary } from './billingApi';

const INVOICE_ID = '11111111-1111-4111-8111-111111111111';
const PATIENT_ID = '22222222-2222-4222-8222-222222222222';
const SECOND_INVOICE_ID = '77777777-7777-4777-8777-777777777777';
const CASHIER_PERMISSIONS = [
  'BILLING_LIST_INVOICES',
  'BILLING_GET_INVOICE',
  'BILLING_ADD_INVOICE_ITEM',
  'BILLING_RECORD_PAYMENT',
  'BILLING_VIEW_TARIFFS',
];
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
  lineItems: [{
    lineItemId: '33333333-3333-4333-8333-333333333333',
    category: 'CONSULTATION',
    description: 'General consultation',
    quantity: 1,
    unitPriceXaf: '7500',
    lineTotalXaf: '7500',
    createdAt: '2026-12-01T10:00:00.000Z',
  }],
  payments: [],
};

const summary: InvoiceSummary = {
  invoiceId: invoice.invoiceId,
  invoiceNumber: invoice.invoiceNumber,
  patientId: invoice.patientId,
  status: invoice.status,
  subtotalXaf: invoice.subtotalXaf,
  discountXaf: invoice.discountXaf,
  netTotalXaf: invoice.netTotalXaf,
  amountPaidXaf: invoice.amountPaidXaf,
  balanceDueXaf: invoice.balanceDueXaf,
  createdAt: invoice.createdAt,
  updatedAt: invoice.updatedAt,
};

function success(data: unknown, meta: Record<string, unknown> = {}) {
  return new Response(JSON.stringify({
    data,
    meta: { correlationId: '00000000-0000-4000-8000-000000000001', ...meta },
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

function renderWorkspace(
  permissions = CASHIER_PERMISSIONS,
  roles: { isAdmin?: boolean; isCashier?: boolean } = { isCashier: true },
) {
  return render(
    <MemoryRouter>
      <BillingWorkspacePage
        language="en"
        permissions={permissions}
        backTo="/portals/cashier"
        isAdmin={roles.isAdmin}
        isCashier={roles.isCashier}
      />
    </MemoryRouter>,
  );
}

function fetchCall(index: number) {
  const [input, init] = fetchMock.mock.calls[index];
  return {
    url: new URL(String(input), 'http://localhost'),
    init: init ?? {},
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
    headers: init?.headers as Record<string, string> | undefined,
  };
}

function listAndInvoiceDetails() {
  fetchMock.mockImplementation(async (input) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname === '/api/v1/billing/invoices' && url.searchParams.has('limit')) {
      return success([summary], { page: { limit: 25, offset: 0, total: '1' } });
    }
    if (url.pathname === `/api/v1/billing/invoices/${INVOICE_ID}`) return success(invoice);
    return new Response(JSON.stringify({ error: { code: 'ERR_NOT_FOUND', message: 'Not found.' } }), { status: 404 });
  });
}

beforeEach(() => {
  sessionStorage.clear();
  sessionStorage.setItem(ACCESS_TOKEN_KEY, 'billing-ui-token');
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Billing workspace', () => {
  it('lists invoices and records a confirmed cashier payment through the Gateway', async () => {
    listAndInvoiceDetails();
    const paidInvoice: InvoiceDetail = {
      ...invoice,
      status: 'PARTIALLY_PAID',
      amountPaidXaf: '2500',
      balanceDueXaf: '5000',
      payments: [{
        paymentId: '44444444-4444-4444-8444-444444444444',
        receiptNumber: 'REC-2026-000001',
        amountXaf: '2500',
        paymentMethod: 'CASH_XAF',
        externalRef: null,
        collectedBy: '55555555-5555-4555-8555-555555555555',
        paidAt: '2026-12-01T11:00:00.000Z',
      }],
    };
    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input), 'http://localhost');
      if (init?.method === 'POST' && url.pathname.endsWith('/payments')) {
        return success({
          invoice: paidInvoice,
          payment: paidInvoice.payments[0],
          receiptHtml: '<html>ignored by the UI</html>',
          idempotentReplay: false,
        }, { idempotentReplay: false });
      }
      if (url.pathname === '/api/v1/billing/invoices' && url.searchParams.has('limit')) {
        return success([summary], { page: { limit: 25, offset: 0, total: '1' } });
      }
      if (url.pathname === `/api/v1/billing/invoices/${INVOICE_ID}`) return success(invoice);
      return new Response(JSON.stringify({ error: { code: 'ERR_NOT_FOUND', message: 'Not found.' } }), { status: 404 });
    });

    renderWorkspace();
    expect(await screen.findByText('INV-2026-000001')).toBeTruthy();
    expect(screen.getByText(PATIENT_ID)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'View invoice' }));
    expect(await screen.findByRole('heading', { name: 'Invoice details' })).toBeTruthy();
    expect(screen.getByText('General consultation')).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'Amount (XAF)' }), { target: { value: '2500' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Payment method' }), { target: { value: 'CASH_XAF' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review payment' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm payment' }));

    expect(await screen.findByText('Payment recorded and receipt issued.')).toBeTruthy();
    expect((await screen.findAllByText('REC-2026-000001')).length).toBeGreaterThanOrEqual(1);
    const paymentCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(paymentCall).toBeTruthy();
    const post = fetchCall(fetchMock.mock.calls.findIndex(([, init]) => init?.method === 'POST'));
    expect(post.url.pathname).toBe(`/api/v1/billing/invoices/${INVOICE_ID}/payments`);
    expect(post.body).toEqual({ amountXaf: '2500', paymentMethod: 'CASH_XAF' });
    expect(post.headers).toMatchObject({
      Authorization: 'Bearer billing-ui-token',
      'Idempotency-Key': expect.stringMatching(/^billing-[a-f0-9]{32}$/),
    });
    expect(screen.queryByText('ignored by the UI')).toBeNull();
  });

  it('keeps focus inside the confirmation modal and restores focus on close', async () => {
    listAndInvoiceDetails();
    const { container } = renderWorkspace();
    await screen.findByText('INV-2026-000001');
    fireEvent.click(screen.getByRole('button', { name: 'View invoice' }));
    await screen.findByRole('heading', { name: 'Invoice details' });
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount (XAF)' }), { target: { value: '2500' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Payment method' }), { target: { value: 'CASH_XAF' } });
    const reviewButton = screen.getByRole('button', { name: 'Review payment' });
    reviewButton.focus();
    fireEvent.click(reviewButton);

    const confirmButton = await screen.findByRole('button', { name: 'Confirm payment' });
    const cancelButton = screen.getByRole('button', { name: 'Cancel' });
    expect(document.activeElement).toBe(confirmButton);
    expect(container.hasAttribute('inert')).toBe(true);

    cancelButton.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(confirmButton);
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(cancelButton);

    fireEvent.click(cancelButton);
    expect(container.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(reviewButton);
  });

  it('rejects a payment larger than the current balance without calling the API', async () => {
    listAndInvoiceDetails();
    renderWorkspace();
    await screen.findByText('INV-2026-000001');
    fireEvent.click(screen.getByRole('button', { name: 'View invoice' }));
    await screen.findByRole('heading', { name: 'Invoice details' });

    fireEvent.change(screen.getByRole('textbox', { name: 'Amount (XAF)' }), { target: { value: '7501' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Payment method' }), { target: { value: 'CASH_XAF' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review payment' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Payment cannot exceed the current balance due.');
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount (XAF)' }), { target: { value: '2500' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Payment method' }), { target: { value: 'MTN_MOMO' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review payment' }));
    expect(await screen.findByText('Enter the Mobile Money provider reference.')).toBeTruthy();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('resets invoice-specific drafts and validation when opening a different invoice', async () => {
    const secondInvoice: InvoiceDetail = {
      ...invoice,
      invoiceId: SECOND_INVOICE_ID,
      invoiceNumber: 'INV-2026-000002',
    };
    const secondSummary: InvoiceSummary = { ...summary, ...secondInvoice };
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname === '/api/v1/billing/invoices' && url.searchParams.has('limit')) {
        return success([summary, secondSummary], { page: { limit: 25, offset: 0, total: '2' } });
      }
      if (url.pathname === `/api/v1/billing/invoices/${INVOICE_ID}`) return success(invoice);
      if (url.pathname === `/api/v1/billing/invoices/${SECOND_INVOICE_ID}`) return success(secondInvoice);
      return new Response('{}', { status: 404 });
    });

    renderWorkspace();
    await screen.findByText('INV-2026-000001');
    fireEvent.click(screen.getAllByRole('button', { name: 'View invoice' })[0]);
    await screen.findByRole('heading', { name: 'Invoice details' });

    fireEvent.change(screen.getByRole('textbox', { name: 'Tariff service code' }), { target: { value: 'bad code' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review item' }));
    expect(await screen.findByText('Use 1–80 letters, numbers, dots, underscores, or hyphens.')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount (XAF)' }), { target: { value: 'invalid' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Payment method' }), { target: { value: 'MTN_MOMO' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'External reference' }), { target: { value: 'pending-ref' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review payment' }));
    expect(await screen.findByText('Enter a positive whole-XAF amount.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Back to invoice list' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'View invoice' })[1]);
    expect(await screen.findByText(/INV-2026-000002/)).toBeTruthy();

    expect((screen.getByRole('textbox', { name: 'Tariff service code' }) as HTMLInputElement).value).toBe('');
    expect((screen.getByRole('spinbutton', { name: 'Quantity' }) as HTMLInputElement).value).toBe('1');
    expect((screen.getByRole('textbox', { name: 'Amount (XAF)' }) as HTMLInputElement).value).toBe('');
    expect((screen.getByRole('combobox', { name: 'Payment method' }) as HTMLSelectElement).value).toBe('');
    expect((screen.getByRole('textbox', { name: 'External reference' }) as HTMLInputElement).value).toBe('');
    expect(screen.queryByText('Use 1–80 letters, numbers, dots, underscores, or hyphens.')).toBeNull();
    expect(screen.queryByText('Enter a positive whole-XAF amount.')).toBeNull();
  });

  it('prevents a detail read started before payment from replacing the post-payment invoice', async () => {
    let holdDetailRead = false;
    let paymentCompleted = false;
    let resolveStaleRead: ((response: Response) => void) | undefined;
    const paidInvoice: InvoiceDetail = {
      ...invoice,
      status: 'PARTIALLY_PAID',
      amountPaidXaf: '2500',
      balanceDueXaf: '5000',
      payments: [{
        paymentId: '44444444-4444-4444-8444-444444444444',
        receiptNumber: 'REC-2026-000003',
        amountXaf: '2500',
        paymentMethod: 'CASH_XAF',
        externalRef: null,
        collectedBy: '55555555-5555-4555-8555-555555555555',
        paidAt: '2026-12-01T11:00:00.000Z',
      }],
    };
    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input), 'http://localhost');
      if (init?.method === 'POST' && url.pathname.endsWith('/payments')) {
        paymentCompleted = true;
        return success({
          invoice: paidInvoice,
          payment: paidInvoice.payments[0],
          receiptHtml: '<html></html>',
          idempotentReplay: false,
        });
      }
      if (url.pathname === '/api/v1/billing/invoices' && url.searchParams.has('limit')) {
        return success([summary], { page: { limit: 25, offset: 0, total: '1' } });
      }
      if (url.pathname === `/api/v1/billing/invoices/${INVOICE_ID}`) {
        if (holdDetailRead) {
          return new Promise<Response>((resolve) => {
            resolveStaleRead = resolve;
          });
        }
        return success(paymentCompleted ? paidInvoice : invoice);
      }
      return new Response('{}', { status: 404 });
    });

    renderWorkspace();
    await screen.findByText('INV-2026-000001');
    fireEvent.click(screen.getByRole('button', { name: 'View invoice' }));
    await screen.findByRole('heading', { name: 'Invoice details' });

    holdDetailRead = true;
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(resolveStaleRead).toBeDefined());
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount (XAF)' }), { target: { value: '2500' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Payment method' }), { target: { value: 'CASH_XAF' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review payment' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm payment' }));
    expect(await screen.findByText('Payment recorded and receipt issued.')).toBeTruthy();

    await act(async () => {
      resolveStaleRead?.(success(invoice));
    });
    await waitFor(() => expect(screen.getByText('Partially paid')).toBeTruthy());
    expect(screen.getAllByText('REC-2026-000003').length).toBeGreaterThan(0);

    holdDetailRead = false;
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => {
      expect(fetchMock.mock.calls.filter(([input]) => (
        new URL(String(input), 'http://localhost').pathname === `/api/v1/billing/invoices/${INVOICE_ID}`
      ))).toHaveLength(3);
    });
    expect((await screen.findAllByText('REC-2026-000003')).length).toBeGreaterThan(0);
  });

  it('appends only a service code and quantity after confirming the financial change', async () => {
    listAndInvoiceDetails();
    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input), 'http://localhost');
      if (init?.method === 'POST' && url.pathname.endsWith('/items')) {
        return success({
          ...invoice,
          lineItems: [...invoice.lineItems, {
            lineItemId: '66666666-6666-4666-8666-666666666666',
            category: 'LABORATORY',
            description: 'Complete blood count',
            quantity: 2,
            unitPriceXaf: '1000',
            lineTotalXaf: '2000',
            createdAt: '2026-12-01T10:00:00.000Z',
          }],
          subtotalXaf: '9500',
          netTotalXaf: '9500',
          balanceDueXaf: '9500',
        });
      }
      if (url.pathname === '/api/v1/billing/invoices' && url.searchParams.has('limit')) {
        return success([summary], { page: { limit: 25, offset: 0, total: '1' } });
      }
      if (url.pathname === `/api/v1/billing/invoices/${INVOICE_ID}`) return success(invoice);
      return new Response('{}', { status: 404 });
    });

    renderWorkspace();
    await screen.findByText('INV-2026-000001');
    fireEvent.click(screen.getByRole('button', { name: 'View invoice' }));
    await screen.findByRole('heading', { name: 'Invoice details' });
    fireEvent.change(screen.getByRole('textbox', { name: 'Tariff service code' }), { target: { value: 'LAB-CBC' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Quantity' }), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review item' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }));

    expect(await screen.findByText('Tariff item added to the invoice.')).toBeTruthy();
    const itemCallIndex = fetchMock.mock.calls.findIndex(([, init]) => init?.method === 'POST');
    const itemCall = fetchCall(itemCallIndex);
    expect(itemCall.url.pathname).toBe(`/api/v1/billing/invoices/${INVOICE_ID}/items`);
    expect(itemCall.body).toEqual({ serviceCode: 'LAB-CBC', quantity: 2 });
    expect(itemCall.body).not.toHaveProperty('unitPriceXaf');
    expect(itemCall.headers?.['Idempotency-Key']).toMatch(/^billing-[a-f0-9]{32}$/);
  });

  it('keeps an uncertain payment confirmation locked to the same idempotent request', async () => {
    listAndInvoiceDetails();
    fetchMock.mockImplementationOnce(async (input) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname === '/api/v1/billing/invoices') return success([summary], { page: { limit: 25, offset: 0, total: '1' } });
      return success(invoice);
    });
    fetchMock.mockImplementationOnce(async () => success(invoice));
    fetchMock.mockRejectedValueOnce(new TypeError('network disconnected'));
    fetchMock.mockResolvedValueOnce(success({
      invoice: { ...invoice, status: 'PARTIALLY_PAID', amountPaidXaf: '2500', balanceDueXaf: '5000' },
      payment: {
        paymentId: '44444444-4444-4444-8444-444444444444',
        receiptNumber: 'REC-2026-000002',
        amountXaf: '2500',
        paymentMethod: 'CASH_XAF',
        externalRef: null,
        collectedBy: '55555555-5555-4555-8555-555555555555',
        paidAt: '2026-12-01T11:00:00.000Z',
      },
      receiptHtml: '<html></html>',
      idempotentReplay: true,
    }));

    renderWorkspace();
    await screen.findByText('INV-2026-000001');
    fireEvent.click(screen.getByRole('button', { name: 'View invoice' }));
    await screen.findByRole('heading', { name: 'Invoice details' });
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount (XAF)' }), { target: { value: '2500' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Payment method' }), { target: { value: 'CASH_XAF' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review payment' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm payment' }));

    expect(await screen.findByText(/could not be reached/i)).toBeTruthy();
    const retryButton = await screen.findByRole('button', { name: 'Retry the same request' });
    fireEvent.click(retryButton);

    await waitFor(() => expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(2));
    const posts = fetchMock.mock.calls
      .map(([, init], index) => ({ init, index }))
      .filter(({ init }) => init?.method === 'POST');
    expect(fetchCall(posts[0].index).headers?.['Idempotency-Key']).toBe(fetchCall(posts[1].index).headers?.['Idempotency-Key']);
    expect(await screen.findByText(/original result for the safely retried request/i)).toBeTruthy();
  });

  it('shows tariff creation only with its permission and submits only the documented fields', async () => {
    const adminPermissions = ['BILLING_VIEW_TARIFFS', 'BILLING_CREATE_TARIFF'];
    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input), 'http://localhost');
      if (init?.method === 'POST') {
        return success({
          serviceCode: 'CONSULT-NEW',
          category: 'CONSULTATION',
          nameEn: 'New consultation',
          nameFr: 'Nouvelle consultation',
          unitPriceXaf: '8000',
          isActive: true,
          createdAt: '2026-12-01T10:00:00.000Z',
          updatedAt: '2026-12-01T10:00:00.000Z',
        }, { idempotentReplay: false });
      }
      if (url.pathname === '/api/v1/billing/tariffs') {
        return success([], { page: { limit: 100, offset: 0, total: '0' } });
      }
      return new Response('{}', { status: 404 });
    });

    renderWorkspace(adminPermissions, { isAdmin: true });
    expect(await screen.findByRole('heading', { name: 'Service tariff catalogue' })).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Tariff service code' }), { target: { value: 'CONSULT-NEW' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Category' }), { target: { value: 'CONSULTATION' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Unit price (XAF)' }), { target: { value: '8000' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Name (English)' }), { target: { value: 'New consultation' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Name (French)' }), { target: { value: 'Nouvelle consultation' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create tariff' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }));

    expect(await screen.findByText('Tariff created.')).toBeTruthy();
    const createCallIndex = fetchMock.mock.calls.findIndex(([, init]) => init?.method === 'POST');
    const createCall = fetchCall(createCallIndex);
    expect(createCall.url.pathname).toBe('/api/v1/billing/tariffs');
    expect(createCall.body).toEqual({
      serviceCode: 'CONSULT-NEW',
      category: 'CONSULTATION',
      nameEn: 'New consultation',
      nameFr: 'Nouvelle consultation',
      unitPriceXaf: '8000',
    });
    expect(createCall.headers?.['Idempotency-Key']).toMatch(/^billing-[a-f0-9]{32}$/);
  });

  it('requires an Admin profile as well as a permission for tariff mutations', async () => {
    fetchMock.mockResolvedValue(success([], { page: { limit: 100, offset: 0, total: '0' } }));
    renderWorkspace(['BILLING_VIEW_TARIFFS', 'BILLING_CREATE_TARIFF'], { isCashier: true });

    expect(await screen.findByRole('heading', { name: 'Service tariff catalogue' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Create tariff' })).toBeNull();
    expect(fetchMock.mock.calls.every(([, init]) => init?.method !== 'POST')).toBe(true);
  });

  it('updates only changed tariff fields and sends the required audit reason', async () => {
    const activeTariff = {
      serviceCode: 'CONSULT-01',
      category: 'CONSULTATION',
      nameEn: 'Consultation',
      nameFr: 'Consultation',
      unitPriceXaf: '7500',
      isActive: true,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input), 'http://localhost');
      if (init?.method === 'PATCH') {
        return success({ ...activeTariff, unitPriceXaf: '8000', updatedAt: '2026-12-02T10:00:00.000Z' });
      }
      if (url.pathname === '/api/v1/billing/tariffs') {
        return success([activeTariff], { page: { limit: 100, offset: 0, total: '1' } });
      }
      return new Response('{}', { status: 404 });
    });

    renderWorkspace(['BILLING_VIEW_TARIFFS', 'BILLING_UPDATE_TARIFF'], { isAdmin: true });
    expect(await screen.findByText('CONSULT-01')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Unit price (XAF)' }), { target: { value: '8000' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Audit reason' }), { target: { value: 'Approved annual review' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }));

    expect(await screen.findByText('Tariff updated.')).toBeTruthy();
    const updateCallIndex = fetchMock.mock.calls.findIndex(([, init]) => init?.method === 'PATCH');
    const updateCall = fetchCall(updateCallIndex);
    expect(updateCall.url.pathname).toBe('/api/v1/billing/tariffs/CONSULT-01');
    expect(updateCall.body).toEqual({ unitPriceXaf: '8000', reason: 'Approved annual review' });
    expect(updateCall.headers?.['Idempotency-Key']).toMatch(/^billing-[a-f0-9]{32}$/);
  });

  it('keeps the creation draft separate from tariff editing and resets it when switching modes', async () => {
    const activeTariff = {
      serviceCode: 'CONSULT-01',
      category: 'CONSULTATION',
      nameEn: 'Consultation',
      nameFr: 'Consultation',
      unitPriceXaf: '7500',
      isActive: true,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    fetchMock.mockResolvedValue(success([activeTariff], { page: { limit: 100, offset: 0, total: '1' } }));

    renderWorkspace(['BILLING_VIEW_TARIFFS', 'BILLING_CREATE_TARIFF', 'BILLING_UPDATE_TARIFF'], { isAdmin: true });
    expect(await screen.findByText('CONSULT-01')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Tariff service code' }), { target: { value: 'UNSAVED-CREATE' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Name (English)' }), { target: { value: 'Unsaved name' } });
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

    expect(screen.queryByRole('heading', { name: 'Create tariff' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Update tariff: CONSULT-01' })).toBeTruthy();
    expect((screen.getByRole('textbox', { name: 'Name (English)' }) as HTMLInputElement).value).toBe('Consultation');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('heading', { name: 'Create tariff' })).toBeTruthy();
    expect((screen.getByRole('textbox', { name: 'Tariff service code' }) as HTMLInputElement).value).toBe('');
    expect((screen.getByRole('textbox', { name: 'Name (English)' }) as HTMLInputElement).value).toBe('');
  });

  it('compares tariff edits to the begin-edit snapshot after the catalogue refreshes', async () => {
    const activeTariff = {
      serviceCode: 'CONSULT-01',
      category: 'CONSULTATION',
      nameEn: 'Consultation',
      nameFr: 'Consultation',
      unitPriceXaf: '7500',
      isActive: true,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    let catalogueReads = 0;
    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input), 'http://localhost');
      if (init?.method === 'PATCH') {
        return success({ ...activeTariff, nameEn: 'General consultation' });
      }
      if (url.pathname === '/api/v1/billing/tariffs') {
        catalogueReads += 1;
        const current = catalogueReads > 1 ? { ...activeTariff, unitPriceXaf: '9000' } : activeTariff;
        return success([current], { page: { limit: 100, offset: 0, total: '1' } });
      }
      return new Response('{}', { status: 404 });
    });

    renderWorkspace(['BILLING_VIEW_TARIFFS', 'BILLING_UPDATE_TARIFF'], { isAdmin: true });
    expect(await screen.findByText('CONSULT-01')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(catalogueReads).toBe(2));
    fireEvent.change(screen.getByRole('textbox', { name: 'Name (English)' }), { target: { value: 'General consultation' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Audit reason' }), { target: { value: 'Name review' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }));

    await screen.findByText('Tariff updated.');
    const updateCall = fetchCall(fetchMock.mock.calls.findIndex(([, init]) => init?.method === 'PATCH'));
    expect(updateCall.body).toEqual({ nameEn: 'General consultation', reason: 'Name review' });
  });

  it('does not expose billing data when the user has no billing permission', () => {
    renderWorkspace([]);
    expect(screen.getByRole('alert').textContent).toContain('Your account does not have a Billing permission.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
