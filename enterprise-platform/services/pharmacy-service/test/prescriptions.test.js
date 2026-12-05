import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { amoxicillin, as, createTestApp, outbox, tokenFor } from './helpers/app.js';
import { resetDb, testPool } from './helpers/db.js';

const INTERNAL = 'i'.repeat(40);
const PHARM_ID = randomUUID();
let pool;
let app;
let admin;
let pharmacist;

beforeAll(() => { pool = testPool(); });
afterAll(async () => { await pool?.end(); });
beforeEach(async () => {
  await resetDb();
  app = createTestApp(pool, { INTERNAL_SERVICE_TOKEN: INTERNAL });
  admin = as(app, await tokenFor('ADMIN'));
  pharmacist = as(app, await tokenFor('PHARMACY', { userId: PHARM_ID }));
});

const addDrug = async (over) => (await admin.post('/api/v1/drugs', amoxicillin(over))).body.data;
const stock = (drugId, quantity) => pharmacist.post('/api/v1/inventory/receive', { drugId, quantity, reason: 'Delivery' });
const stockOf = async (drugId) => (await pool.query('SELECT current_stock FROM drug_inventory WHERE drug_id = $1', [drugId])).rows[0].current_stock;
const sendEvent = (body, token = INTERNAL) => request(app).post('/api/v1/internal/events')
  .set('X-Internal-Token', token).set('X-Service-Name', 'clinical-svc').send(body);
const rxEvent = (drugs, over = {}) => ({
  eventId: randomUUID(), eventType: 'prescription.created.v1', timestamp: new Date().toISOString(), source: 'clinical-service',
  data: {
    prescriptionId: randomUUID(), encounterId: randomUUID(), patientId: randomUUID(), patientName: 'Awa Diallo',
    prescribedBy: randomUUID(), prescribedAt: '2027-01-04T08:00:00Z',
    items: drugs.map((d) => ({ drugId: d.drugId, drugName: d.drugName, dosage: '500mg', frequency: '3x daily', duration: '7 days', route: 'oral' })),
    ...over,
  },
});
const prescribe = async (drugs) => {
  const evt = rxEvent(drugs);
  expect((await sendEvent(evt)).status).toBe(201);
  return evt.data.prescriptionId;
};
const dispense = (id, items, who = pharmacist) => who.post(`/api/v1/prescriptions/${id}/dispense`, { items });

describe('prescription.created.v1 intake (SRS-INT-28)', () => {
  it('queues the prescription as PENDING; repeats by eventId or prescriptionId change nothing', async () => {
    const d = await addDrug();
    const evt = rxEvent([d]);
    expect((await sendEvent(evt)).body.data).toEqual({ applied: true, duplicate: false });
    const again = await sendEvent(evt);
    expect(again.status).toBe(200);
    expect(again.body.data).toEqual({ applied: false, duplicate: true });
    expect((await sendEvent({ ...evt, eventId: randomUUID() })).body.data).toEqual({ applied: false, duplicate: true });
    const queue = await pharmacist.get('/api/v1/prescriptions');
    expect(queue.body.data.items).toHaveLength(1);
    expect(queue.body.data.items[0]).toMatchObject({ prescriptionId: evt.data.prescriptionId, status: 'PENDING', patientName: 'Awa Diallo', items: [expect.objectContaining({ drugId: d.drugId, dosage: '500mg' })] });
  });

  it('accepts the platform envelope (payload instead of data)', async () => {
    const d = await addDrug();
    const { data, ...rest } = rxEvent([d]);
    expect((await sendEvent({ ...rest, payload: data })).status).toBe(201);
  });

  it('accepts an event without patientName (OD-PHA-007): the queue shows the patient by id', async () => {
    const d = await addDrug();
    const evt = rxEvent([d]);
    delete evt.data.patientName;
    expect((await sendEvent(evt)).status).toBe(201);
    const queue = await pharmacist.get('/api/v1/prescriptions');
    expect(queue.body.data.items[0]).toMatchObject({ prescriptionId: evt.data.prescriptionId, patientId: evt.data.patientId, patientName: null });
  });

  it('validates the event and refuses callers without the internal token', async () => {
    const res = await sendEvent({ eventId: 'e1', eventType: 'prescription.updated.v1', data: { prescriptionId: 'x', items: [] } });
    expect(res.status).toBe(422);
    expect(res.body.error.fields.map((f) => f.field)).toEqual(['eventType', 'data.prescriptionId', 'data.encounterId', 'data.patientId', 'data.prescribedBy', 'data.prescribedAt', 'data.items']);
    expect((await sendEvent(rxEvent([]), 'wrong')).status).toBe(401);
    expect((await request(app).post('/api/v1/internal/events').set('Authorization', `Bearer ${await tokenFor('ADMIN')}`).send({})).status).toBe(401);
  });
});

describe('queue and detail (FR-PHA-01)', () => {
  it('vetoes only the denied action for an otherwise permitted pharmacist', async () => {
    const restricted = as(app, await tokenFor('PHARMACY', { claims: { deniedPermissions: ['VIEW_PRESCRIPTIONS'] } }));
    expect((await restricted.get('/api/v1/prescriptions')).status).toBe(403);
    expect((await restricted.get('/api/v1/drugs')).status).toBe(200);
  });

  it('does not grant pharmacist routes absent from a signed allow-list', async () => {
    const reception = as(app, await tokenFor('PHARMACY', {
      claims: { permissions: ['register', 'search', 'BOOK_APPOINTMENT', 'CHECK_IN', 'VIEW_QUEUE'] },
    }));
    expect((await reception.get('/api/v1/drugs')).status).toBe(403);
  });

  it('lists by status oldest first; detail includes dispenses and is audited', async () => {
    const d = await addDrug();
    await stock(d.drugId, 100);
    const first = await prescribe([d]);
    const second = await prescribe([d]);
    expect((await pharmacist.get('/api/v1/prescriptions')).body.data.items.map((p) => p.prescriptionId)).toEqual([first, second]);
    await dispense(first, [{ drugId: d.drugId, quantityDispensed: 10 }]);
    expect((await admin.get('/api/v1/prescriptions?status=DISPENSED')).body.data.pagination.total).toBe(1);
    const detail = await pharmacist.get(`/api/v1/prescriptions/${first}`);
    expect(detail.body.data).toMatchObject({ status: 'DISPENSED', dispenses: [{ drugId: d.drugId, quantityRequested: 10, quantityDispensed: 10, dispensedBy: PHARM_ID }] });
    expect((await outbox(pool, 'audit.recorded.v1')).map((r) => r.payload.action)).toContain('PRESCRIPTION_VIEWED');
    expect((await pharmacist.get('/api/v1/prescriptions?status=DONE')).body.error.fields[0].field).toBe('status');
    expect((await pharmacist.get(`/api/v1/prescriptions/${randomUUID()}`)).status).toBe(404);
  });
});

describe('dispense (FR-PHA-02, SRS-BRL-05, OD-PHA-001)', () => {
  it('full dispense: stock decremented, DISPENSED movement referencing the record, event and audit', async () => {
    const d = await addDrug({ minimumStockLevel: 0 });
    await stock(d.drugId, 100);
    const id = await prescribe([d]);
    const res = await dispense(id, [{ drugId: d.drugId, quantityDispensed: 30, batchNumber: 'B-1' }]);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      prescriptionId: id, status: 'DISPENSED', dispensedBy: PHARM_ID, rejected: [],
      items: [{ drugId: d.drugId, drugName: 'Amoxicillin 500mg', quantityRequested: 30, quantityDispensed: 30, stockAfter: 70, batchNumber: 'B-1', note: 'Fully dispensed' }],
    });
    expect(await stockOf(d.drugId)).toBe(70);
    const { rows: [mv] } = await pool.query(`SELECT * FROM stock_movement WHERE movement_type = 'DISPENSED'`);
    expect(mv).toMatchObject({ quantity: -30, reference_id: res.body.data.items[0].dispenseId, user_id: PHARM_ID });
    const [evt] = await outbox(pool, 'pharmacy.drug.dispensed.v1');
    expect(evt.payload).toMatchObject({ prescriptionId: id, status: 'DISPENSED', items: [{ drugId: d.drugId, quantityDispensed: 30, stockAfter: 70 }] });
    expect(JSON.stringify(evt.payload)).not.toContain('Awa'); // no PHI in events
    const audit = (await outbox(pool, 'audit.recorded.v1')).find((r) => r.payload.action === 'PRESCRIPTION_DISPENSED');
    expect(audit.payload.details.items[0]).toMatchObject({ quantityDispensed: 30, isControlledSubstance: false });
    expect((await dispense(id, [{ drugId: d.drugId, quantityDispensed: 1 }])).body.error).toMatchObject({ code: 'ERR_BUSINESS_RULE', details: { rule: 'SM-PHA-01', status: 'DISPENSED' } });
  });

  it('short stock dispenses what is available; the item stays open and a later dispense completes it', async () => {
    const amox = await addDrug({ minimumStockLevel: 5 });
    const para = await addDrug({ drugName: 'Paracetamol 500mg', minimumStockLevel: 0 });
    await stock(amox.drugId, 20);
    await stock(para.drugId, 80);
    const id = await prescribe([amox, para]);
    const res = await dispense(id, [{ drugId: amox.drugId, quantityDispensed: 30 }, { drugId: para.drugId, quantityDispensed: 30 }]);
    expect(res.body.data.status).toBe('PARTIALLY_DISPENSED');
    expect(res.body.data.items.map((i) => [i.drugName, i.quantityDispensed, i.stockAfter, i.note])).toEqual([
      ['Amoxicillin 500mg', 20, 0, 'Partial dispense: insufficient stock for full quantity'],
      ['Paracetamol 500mg', 30, 50, 'Fully dispensed'],
    ]);
    expect(await outbox(pool, 'pharmacy.stock.low.v1')).toHaveLength(1);
    // Paracetamol is complete and cannot be dispensed again
    const twice = await dispense(id, [{ drugId: para.drugId, quantityDispensed: 1 }]);
    expect(twice.body.error.fields).toEqual([{ field: 'items[0].drugId', message: 'has already been fully dispensed' }]);
    // a partially dispensed prescription cannot be cancelled (OD-PHA-004)
    expect((await pharmacist.post(`/api/v1/prescriptions/${id}/cancel`, { reason: 'x' })).status).toBe(422);
    await stock(amox.drugId, 50);
    const rest = await dispense(id, [{ drugId: amox.drugId, quantityDispensed: 10 }]);
    expect(rest.body.data).toMatchObject({ status: 'DISPENSED', items: [{ quantityDispensed: 10, stockAfter: 40 }] });
  });

  it('a zero-stock item is rejected while the others are dispensed', async () => {
    const amox = await addDrug();
    const para = await addDrug({ drugName: 'Paracetamol 500mg' });
    await stock(para.drugId, 50);
    const id = await prescribe([amox, para]);
    const res = await dispense(id, [{ drugId: amox.drugId, quantityDispensed: 10 }, { drugId: para.drugId, quantityDispensed: 10 }]);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      status: 'PARTIALLY_DISPENSED', items: [{ drugId: para.drugId, quantityDispensed: 10 }],
      rejected: [{ drugId: amox.drugId, drugName: 'Amoxicillin 500mg', currentStock: 0, reason: 'ZERO_STOCK' }],
    });
  });

  it('all items at zero stock: 422 with the SRS-BRL-05 details and nothing changes', async () => {
    const amox = await addDrug();
    const para = await addDrug({ drugName: 'Paracetamol 500mg' });
    const id = await prescribe([amox, para]);
    const one = await dispense(id, [{ drugId: amox.drugId, quantityDispensed: 10 }]);
    expect(one.status).toBe(422);
    expect(one.body.error).toMatchObject({
      code: 'ERR_BUSINESS_RULE', message: 'Cannot dispense: Amoxicillin 500mg has zero stock',
      details: { rule: 'SRS-BRL-05', drugId: amox.drugId, drugName: 'Amoxicillin 500mg', currentStock: 0 },
    });
    const both = await dispense(id, [{ drugId: amox.drugId, quantityDispensed: 1 }, { drugId: para.drugId, quantityDispensed: 1 }]);
    expect(both.body.error.details.items).toHaveLength(2);
    expect((await pharmacist.get(`/api/v1/prescriptions/${id}`)).body.data).toMatchObject({ status: 'PENDING', dispenses: [] });
    expect(await outbox(pool, 'pharmacy.drug.dispensed.v1')).toHaveLength(0);
  });

  it('validates items and refuses drugs not on the prescription or inactive', async () => {
    const d = await addDrug();
    const other = await addDrug({ drugName: 'Other' });
    await stock(d.drugId, 10);
    const id = await prescribe([d]);
    const bad = await dispense(id, [{ drugId: d.drugId, quantityDispensed: 0 }, { drugId: d.drugId, quantityDispensed: 1, extra: 1 }, 'x']);
    expect(bad.body.error.fields.map((f) => f.field)).toEqual(['items[0].quantityDispensed', 'items[1].extra', 'items[1].drugId', 'items[2]']);
    expect((await pharmacist.post(`/api/v1/prescriptions/${id}/dispense`, { items: [] })).body.error.fields[0].field).toBe('items');
    expect((await dispense(id, [{ drugId: other.drugId, quantityDispensed: 1 }])).body.error.fields[0].message).toBe('is not a drug on this prescription');
    await admin.patch(`/api/v1/drugs/${d.drugId}`, { isActive: false });
    expect((await dispense(id, [{ drugId: d.drugId, quantityDispensed: 1 }])).body.error.details.rule).toBe('SM-PHA-03');
    expect((await dispense(randomUUID(), [{ drugId: d.drugId, quantityDispensed: 1 }])).status).toBe(404);
  });

  it('only PHARMACY dispenses (Admin cannot)', async () => {
    const d = await addDrug();
    const id = await prescribe([d]);
    expect((await dispense(id, [{ drugId: d.drugId, quantityDispensed: 1 }], admin)).status).toBe(403);
    expect((await as(app, await tokenFor('DOCTOR')).get('/api/v1/prescriptions')).status).toBe(403);
  });

  it('concurrent dispenses of one drug never oversell (SRS-BRL-12)', async () => {
    const d = await addDrug({ minimumStockLevel: 0 });
    await stock(d.drugId, 10);
    const ids = [];
    for (let i = 0; i < 6; i += 1) ids.push(await prescribe([d]));
    const results = await Promise.all(ids.map((id) => dispense(id, [{ drugId: d.drugId, quantityDispensed: 3 }])));
    const given = results.filter((r) => r.status === 200).reduce((n, r) => n + r.body.data.items[0].quantityDispensed, 0);
    expect(given).toBe(10);
    expect(results.filter((r) => r.status === 422)).toHaveLength(2);
    expect(await stockOf(d.drugId)).toBe(0);
  });
});

describe('cancel (FR-PHA-05, OD-PHA-004)', () => {
  it('PHARMACY or ADMIN cancel a PENDING prescription with a reason; CANCELLED is terminal', async () => {
    const d = await addDrug();
    await stock(d.drugId, 10);
    const id = await prescribe([d]);
    expect((await admin.post(`/api/v1/prescriptions/${id}/cancel`, {})).body.error.fields[0].field).toBe('reason');
    const res = await admin.post(`/api/v1/prescriptions/${id}/cancel`, { reason: 'Prescriber withdrew it' });
    expect(res.body.data).toMatchObject({ status: 'CANCELLED', cancelReason: 'Prescriber withdrew it', cancelledAt: expect.any(String) });
    expect((await pharmacist.post(`/api/v1/prescriptions/${id}/cancel`, { reason: 'again' })).body.error.details).toEqual({ rule: 'OD-PHA-004', status: 'CANCELLED' });
    expect((await dispense(id, [{ drugId: d.drugId, quantityDispensed: 1 }])).body.error.details.status).toBe('CANCELLED');
    expect((await outbox(pool, 'audit.recorded.v1')).map((r) => r.payload.action)).toContain('PRESCRIPTION_CANCELLED');
  });
});
