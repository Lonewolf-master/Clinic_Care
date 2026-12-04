import test from 'node:test';
import assert from 'node:assert/strict';
import { BillingRepository } from '../src/repositories/billing.repository.js';

const invoiceId = '7df7ceea-e702-4ea6-9d22-23e693c312d5';
const patientId = '809f0c49-67c4-48b0-8d91-5f5ca45ef0aa';
const encounterId = 'bb4d8df6-7ce1-4ce0-95ab-c400bc995271';
const timestamp = new Date('2026-12-04T10:00:00.000Z');

function invoiceRow(overrides = {}) {
  return {
    invoice_id: invoiceId,
    invoice_number: 'INV-2026-000001',
    patient_id: patientId,
    encounter_id: encounterId,
    subtotal_xaf: '2000',
    discount_xaf: '0',
    net_total_xaf: '2000',
    amount_paid_xaf: '0',
    balance_due_xaf: '2000',
    status: 'UNPAID',
    created_at: timestamp,
    updated_at: timestamp,
    ...overrides,
  };
}

function createFakePool(initialInvoice) {
  const state = {
    invoice: initialInvoice,
    lines: [],
    counter: 0,
  };
  const client = {
    release() {},
    async query(statement, values = []) {
      const sql = statement.replace(/\s+/g, ' ').trim();
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql)) return { rowCount: 0, rows: [] };
      if (sql.startsWith('SELECT pg_advisory_xact_lock')) return { rowCount: 1, rows: [{}] };
      if (sql.includes('FROM billing_invoice_line_items AS line')) return { rowCount: 0, rows: [] };
      if (sql.includes('FROM billing_invoice_line_items') && sql.includes('WHERE created_by')) {
        return { rowCount: 0, rows: [] };
      }
      if (sql.includes('FROM billing_invoices') && sql.includes('WHERE encounter_id = $1')) {
        return { rowCount: state.invoice ? 1 : 0, rows: state.invoice ? [state.invoice] : [] };
      }
      if (sql.includes('FROM billing_invoices') && sql.includes('WHERE invoice_id = $1')) {
        return {
          rowCount: state.invoice?.invoice_id === values[0] ? 1 : 0,
          rows: state.invoice?.invoice_id === values[0] ? [state.invoice] : [],
        };
      }
      if (sql.includes('SELECT clock_timestamp() AS current_time')) {
        return { rowCount: 1, rows: [{ current_time: timestamp }] };
      }
      if (sql.startsWith('INSERT INTO billing_number_counters')) {
        state.counter += 1;
        return { rowCount: 1, rows: [{ last_number: state.counter }] };
      }
      if (sql.startsWith('INSERT INTO billing_invoices')) {
        state.invoice = invoiceRow({
          invoice_id: values[0],
          invoice_number: values[1],
          patient_id: values[2],
          encounter_id: values[3],
          subtotal_xaf: '0',
          net_total_xaf: '0',
          balance_due_xaf: '0',
        });
        return { rowCount: 1, rows: [] };
      }
      if (sql.includes('FROM billing_service_tariffs')) {
        return {
          rowCount: 1,
          rows: [{
            service_code: 'CONSULT-01',
            category: 'CONSULTATION',
            name_en: 'General consultation',
            unit_price_xaf: '7500',
          }],
        };
      }
      if (sql.startsWith('INSERT INTO billing_invoice_line_items')) {
        const manual = sql.includes('VALUES ($1, $2, NULL, NULL, NULL');
        state.lines.push({
          line_item_id: values[0],
          invoice_id: values[1],
          source_service: manual ? null : values[2],
          source_entity_id: manual ? null : values[3],
          source_event_id: manual ? null : values[4],
          idempotency_key: manual ? values[2] : null,
          request_hash: manual ? values[3] : null,
          created_by: manual ? values[4] : null,
          service_code: values[5],
          category: values[6],
          description: values[7],
          quantity: values[8],
          unit_price_xaf: values[9],
          line_total_xaf: values[10],
          created_at: timestamp,
        });
        return { rowCount: 1, rows: [{ line_item_id: values[0] }] };
      }
      if (sql.startsWith('UPDATE billing_invoices')) {
        if (sql.includes('subtotal_xaf = subtotal_xaf +')) {
          state.invoice.subtotal_xaf = (BigInt(state.invoice.subtotal_xaf) + BigInt(values[1])).toString();
          state.invoice.net_total_xaf = (BigInt(state.invoice.net_total_xaf) + BigInt(values[1])).toString();
          state.invoice.balance_due_xaf = (BigInt(state.invoice.balance_due_xaf) + BigInt(values[1])).toString();
        } else {
          state.invoice.subtotal_xaf = values[1];
          state.invoice.net_total_xaf = values[2];
          state.invoice.balance_due_xaf = (BigInt(values[2]) - BigInt(state.invoice.amount_paid_xaf)).toString();
        }
        return { rowCount: 1, rows: [] };
      }
      if (sql.startsWith('SELECT line_item_id, category')) {
        return {
          rowCount: state.lines.length,
          rows: state.lines.map((line) => ({
            line_item_id: line.line_item_id,
            category: line.category,
            description: line.description,
            quantity: line.quantity,
            unit_price_xaf: line.unit_price_xaf,
            line_total_xaf: line.line_total_xaf,
            created_at: line.created_at,
          })),
        };
      }
      if (sql.startsWith('SELECT payment_id, invoice_id')) return { rowCount: 0, rows: [] };
      throw new Error(`Unexpected repository query: ${sql}`);
    },
  };

  return {
    state,
    pool: {
      connect: async () => client,
      query: (...args) => client.query(...args),
    },
  };
}

test('manual tariff append updates invoice totals from database values', async () => {
  const { pool, state } = createFakePool(invoiceRow());
  const repository = new BillingRepository(pool, { clinicTimeZone: 'Africa/Douala' });

  const result = await repository.addManualItem({
    invoiceId,
    serviceCode: 'CONSULT-01',
    quantity: 2,
    actorId: 'c0d0f9f5-cc54-446c-93ee-77fc3ff22289',
    idempotencyKey: 'manual-item-key-01',
    requestHash: 'a'.repeat(64),
  });

  assert.equal(result.invoice.subtotalXaf, '17000');
  assert.equal(result.invoice.lineItems[0].lineTotalXaf, '15000');
  assert.equal(state.lines.length, 1);
});

test('consultation event creates an encounter invoice and bills its tariff once', async () => {
  const { pool, state } = createFakePool(null);
  const repository = new BillingRepository(pool, { clinicTimeZone: 'Africa/Douala' });

  const result = await repository.addBillableEvent({
    eventId: '5966f6b3-314f-4fa9-8c6b-ec3af6274bd1',
    type: 'consultation.completed.v1',
    occurredAt: '2026-12-04T10:00:00.000Z',
    correlationId: 'request-12345678',
    data: {
      patientId,
      encounterId,
      sourceEntityId: 'encounter-0001',
      serviceCode: 'CONSULT-01',
      quantity: 1,
    },
  });

  assert.match(result.invoice.invoiceId, /^[0-9a-f-]{36}$/i);
  assert.equal(result.invoice.netTotalXaf, '7500');
  assert.equal(result.invoice.lineItems.length, 1);
  assert.equal(state.lines[0].source_entity_id, 'encounter-0001');
});
