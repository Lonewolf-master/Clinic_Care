import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { unauthorized } from '../src/domain/errors.js';

const cashierId = 'c0d0f9f5-cc54-446c-93ee-77fc3ff22289';
const invoiceId = '7df7ceea-e702-4ea6-9d22-23e693c312d5';

function createInvoice() {
  return {
    invoiceId,
    invoiceNumber: 'INV-2026-000001',
    patientId: '809f0c49-67c4-48b0-8d91-5f5ca45ef0aa',
    encounterId: 'bb4d8df6-7ce1-4ce0-95ab-c400bc995271',
    subtotalXaf: '5000',
    discountXaf: '0',
    netTotalXaf: '5000',
    amountPaidXaf: '5000',
    balanceDueXaf: '0',
    status: 'PAID',
    createdAt: new Date('2026-12-04T10:00:00.000Z'),
    updatedAt: new Date('2026-12-04T10:01:00.000Z'),
    lineItems: [{
      lineItemId: '98b410a2-113f-4b54-a877-b88e22785e71',
      category: 'CONSULTATION',
      description: '<Consultation & care>',
      quantity: 1,
      unitPriceXaf: '5000',
      lineTotalXaf: '5000',
      createdAt: new Date('2026-12-04T10:00:00.000Z'),
    }],
    payments: [],
  };
}

async function withServer(t, { role = 'Cashier', deniedPermissions = [], permissions, authenticate } = {}) {
  let receivedPayment;
  const invoice = createInvoice();
  const repository = {
    healthCheck: async () => {},
    getInvoice: async () => invoice,
    listInvoices: async () => ({ rows: [invoice], total: '1' }),
    listTariffs: async () => ({ rows: [], total: '0' }),
    createTariff: async ({ input }) => ({ tariff: input, idempotentReplay: false }),
    updateTariff: async ({ serviceCode, changes }) => ({
      tariff: { serviceCode, ...changes, unitPriceXaf: changes.unitPriceXaf?.toString() || '0' },
      idempotentReplay: false,
    }),
  };
  const billingService = {
    addManualItem: async () => ({ invoice, idempotentReplay: false }),
    recordPayment: async (input) => {
      receivedPayment = input;
      const payment = {
        paymentId: 'f04b7257-9e19-45fe-a5ba-44a7a4af0309',
        invoiceId,
        receiptNumber: 'REC-2026-000001',
        amountXaf: '5000',
        paymentMethod: input.paymentMethod,
        externalRef: input.externalRef,
        collectedBy: cashierId,
        paidAt: new Date('2026-12-04T10:01:00.000Z'),
      };
      return { payment, invoice, idempotentReplay: false };
    },
  };
  const app = createApp({
    config: { apiDocsEnabled: false, clinicName: '<Clinic>' },
    repository,
    billingService,
    openApiSpec: {},
    authenticate: authenticate || ((req, _res, next) => {
      req.auth = { userId: cashierId, roles: [role], deniedPermissions, ...(permissions ? { permissions } : {}) };
      next();
    }),
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));
  return {
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    getReceivedPayment: () => receivedPayment,
  };
}

test('payment endpoint preserves exact XAF, correlation and safe printable receipt HTML', async (t) => {
  const server = await withServer(t);
  const response = await fetch(`${server.baseUrl}/api/v1/billing/invoices/${invoiceId}/payments`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'idempotency-key': 'payment-retry-key-01',
      'x-correlation-id': 'billing-test-123',
    },
    body: JSON.stringify({ amountXaf: '5000', paymentMethod: 'CASH_XAF' }),
  });
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(response.headers.get('x-correlation-id'), 'billing-test-123');
  assert.equal(server.getReceivedPayment().amountXaf, 5000n);
  assert.equal(body.data.payment.receiptNumber, 'REC-2026-000001');
  assert.match(body.data.receiptHtml, /&lt;Clinic&gt;/);
  assert.match(body.data.receiptHtml, /&lt;Consultation &amp; care&gt;/);
  assert.match(body.data.receiptHtml, /5,000 XAF/);
  assert.match(body.data.receiptHtml, /<td>5,000<\/td>/);
});

test('payment route enforces cashier-only collection', async (t) => {
  const server = await withServer(t, { role: 'Admin' });
  const response = await fetch(`${server.baseUrl}/api/v1/billing/invoices/${invoiceId}/payments`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'idempotency-key': 'payment-retry-key-02',
    },
    body: JSON.stringify({ amountXaf: '5000', paymentMethod: 'CASH_XAF' }),
  });
  const body = await response.json();

  assert.equal(response.status, 403);
  assert.equal(body.error.code, 'ERR_FORBIDDEN');
});

test('cashiers cannot view inactive tariffs', async (t) => {
  const server = await withServer(t);
  const response = await fetch(`${server.baseUrl}/api/v1/billing/tariffs?isActive=false`);
  const body = await response.json();

  assert.equal(response.status, 403);
  assert.equal(body.error.code, 'ERR_FORBIDDEN');
});

test('action veto blocks a permitted billing action without changing other actions', async (t) => {
  const server = await withServer(t, {
    role: 'Cashier',
    deniedPermissions: ['BILLING_VIEW_TARIFFS'],
  });
  const denied = await fetch(`${server.baseUrl}/api/v1/billing/tariffs`);
  const unaffected = await fetch(`${server.baseUrl}/api/v1/billing/invoices`);

  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).error.code, 'ERR_FORBIDDEN');
  assert.equal(unaffected.status, 200);
});

test('a present permissions allow-list blocks a role-permitted billing action it omits', async (t) => {
  const server = await withServer(t, {
    role: 'Cashier',
    permissions: ['register', 'search', 'BOOK_APPOINTMENT', 'CHECK_IN', 'VIEW_QUEUE'],
  });
  const response = await fetch(`${server.baseUrl}/api/v1/billing/invoices`);

  assert.equal(response.status, 403);
  assert.equal((await response.json()).error.code, 'ERR_FORBIDDEN');
});

test('Admin can create a tariff with an idempotency key', async (t) => {
  const server = await withServer(t, { role: 'Admin' });
  const response = await fetch(`${server.baseUrl}/api/v1/billing/tariffs`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'idempotency-key': 'tariff-create-0001',
    },
    body: JSON.stringify({
      serviceCode: 'CONSULT-01',
      category: 'CONSULTATION',
      nameEn: 'General consultation',
      nameFr: 'Consultation generale',
      unitPriceXaf: '7500',
    }),
  });
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(body.data.serviceCode, 'CONSULT-01');
  assert.equal(body.data.unitPriceXaf, '7500');
  assert.equal(body.meta.idempotentReplay, false);
});

test('authentication failures use the safe error envelope', async (t) => {
  const server = await withServer(t, {
    authenticate: (_req, _res, next) => next(unauthorized()),
  });
  // A protected data route: health probes stay open without a token (same contract as
  // appointment-service's "keeps the health probe open without a token").
  const response = await fetch(`${server.baseUrl}/api/v1/billing/tariffs`);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.error.code, 'ERR_UNAUTHENTICATED');
  assert.equal(typeof body.correlationId, 'string');
});
