import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { amoxicillin, as, createTestApp, outbox, tokenFor } from './helpers/app.js';
import { resetDb, testPool } from './helpers/db.js';

let pool;
let app;
let admin;
let pharmacist;
const ADMIN_ID = randomUUID();
const PHARM_ID = randomUUID();

beforeAll(async () => {
  pool = testPool();
  admin = as(null, await tokenFor('ADMIN', { userId: ADMIN_ID }));
  pharmacist = as(null, await tokenFor('PHARMACY', { userId: PHARM_ID }));
});
afterAll(async () => { await pool?.end(); });
beforeEach(async () => {
  await resetDb();
  app = createTestApp(pool);
  admin = as(app, await tokenFor('ADMIN', { userId: ADMIN_ID }));
  pharmacist = as(app, await tokenFor('PHARMACY', { userId: PHARM_ID }));
});

const addDrug = async (over) => (await admin.post('/api/v1/drugs', amoxicillin(over))).body.data;
const receive = (drugId, quantity, who = pharmacist) => who.post('/api/v1/inventory/receive', { drugId, quantity, reason: 'Monthly delivery', batchNumber: 'B-2027-01' });
const adjust = (drugId, movementType, quantity) => pharmacist.post('/api/v1/inventory/adjust', { drugId, movementType, quantity, reason: 'Count correction' });
const stockOf = async (drugId) => (await pool.query('SELECT current_stock FROM drug_inventory WHERE drug_id = $1', [drugId])).rows[0].current_stock;
const movementSum = async (drugId) => Number((await pool.query('SELECT COALESCE(SUM(quantity), 0) AS s FROM stock_movement WHERE drug_id = $1', [drugId])).rows[0].s);

describe('formulary (FR-PHA-06, TC-PHA-006)', () => {
  it('Admin adds a drug with a zero inventory row; audited through the outbox', async () => {
    const res = await admin.post('/api/v1/drugs', amoxicillin());
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ drugId: expect.any(String), drugName: 'Amoxicillin 500mg', isActive: true, minimumStockLevel: 20, isControlledSubstance: false });
    expect(await stockOf(res.body.data.drugId)).toBe(0);
    const [audit] = await outbox(pool, 'audit.recorded.v1');
    expect(audit.payload).toMatchObject({ userId: ADMIN_ID, role: 'ADMIN', action: 'DRUG_CREATED', resourceType: 'DRUG', resourceId: res.body.data.drugId });
  });

  it('minimumStockLevel defaults to 0; 422 lists every bad field; unknown fields are refused', async () => {
    const { minimumStockLevel, ...noMin } = amoxicillin();
    void minimumStockLevel;
    expect((await admin.post('/api/v1/drugs', noMin)).body.data.minimumStockLevel).toBe(0);
    const bad = await admin.post('/api/v1/drugs', { drugName: ' ', unit: 'x'.repeat(51), isControlledSubstance: 'no', minimumStockLevel: -1, colour: 'red' });
    expect(bad.status).toBe(422);
    expect(bad.body.error.fields.map((f) => f.field)).toEqual(['colour', 'drugName', 'unit', 'category', 'dosageForms', 'isControlledSubstance', 'minimumStockLevel']);
  });

  it('409 for a duplicate active name (case-insensitive); an inactive duplicate is allowed', async () => {
    const first = await addDrug();
    const dup = await admin.post('/api/v1/drugs', amoxicillin({ drugName: 'AMOXICILLIN 500MG' }));
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('ERR_DUPLICATE');
    await admin.patch(`/api/v1/drugs/${first.drugId}`, { isActive: false });
    expect((await admin.post('/api/v1/drugs', amoxicillin())).status).toBe(201);
    // reactivating the old one would now clash
    expect((await admin.patch(`/api/v1/drugs/${first.drugId}`, { isActive: true })).status).toBe(409);
  });

  it('PATCH changes fields, audits deactivation separately, and refuses empty or unknown changes', async () => {
    const d = await addDrug();
    const res = await admin.patch(`/api/v1/drugs/${d.drugId}`, { minimumStockLevel: 100, brandName: null, isActive: false });
    expect(res.body.data).toMatchObject({ minimumStockLevel: 100, brandName: null, isActive: false });
    const actions = (await outbox(pool, 'audit.recorded.v1')).map((r) => r.payload.action);
    expect(actions.sort()).toEqual(['DRUG_CREATED', 'DRUG_DEACTIVATED', 'DRUG_UPDATED']);
    expect((await admin.patch(`/api/v1/drugs/${d.drugId}`, {})).body.error.fields[0].field).toBe('body');
    expect((await admin.patch(`/api/v1/drugs/${d.drugId}`, { currentStock: 5 })).body.error.fields[0]).toMatchObject({ field: 'currentStock' });
    expect((await admin.patch(`/api/v1/drugs/${randomUUID()}`, { unit: 'vial' })).status).toBe(404);
    expect((await admin.patch('/api/v1/drugs/not-a-uuid', { unit: 'vial' })).status).toBe(404);
  });

  it('lists and searches the formulary; Pharmacy can read it but not change it', async () => {
    await addDrug();
    await addDrug({ drugName: 'Paracetamol 500mg', brandName: 'Doliprane', category: 'Analgesic', minimumStockLevel: 0 });
    expect((await pharmacist.get('/api/v1/drugs?search=dolip')).body.data.items.map((d) => d.drugName)).toEqual(['Paracetamol 500mg']);
    expect((await pharmacist.get('/api/v1/drugs?category=antibiotic')).body.data.pagination.total).toBe(1);
    expect((await pharmacist.post('/api/v1/drugs', amoxicillin({ drugName: 'X' }))).status).toBe(403);
    expect((await pharmacist.patch(`/api/v1/drugs/${randomUUID()}`, { unit: 'x' })).status).toBe(403);
  });
});

describe('categories (OD-PHA-005 Option A)', () => {
  it('lists the categories of active drugs once each, in the most used spelling', async () => {
    await addDrug({ drugName: 'A', category: 'Antibiotic' });
    await addDrug({ drugName: 'B', category: 'Antibiotic' });
    await addDrug({ drugName: 'C', category: 'antibiotic' });
    await addDrug({ drugName: 'D', category: 'Analgesic' });
    const old = await addDrug({ drugName: 'E', category: 'Vitamin' });
    await admin.patch(`/api/v1/drugs/${old.drugId}`, { isActive: false });
    const res = await pharmacist.get('/api/v1/drugs/categories');
    expect(res.body.data.items).toEqual([{ category: 'Analgesic', drugCount: 1 }, { category: 'Antibiotic', drugCount: 3 }]);
  });
});

describe('stock movements (FR-PHA-03, TC-PHA-003)', () => {
  it('receive adds stock, records an append-only RECEIVED movement and queues stock.received + audit', async () => {
    const d = await addDrug();
    const res = await receive(d.drugId, 200);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ drugId: d.drugId, movementType: 'RECEIVED', quantity: 200, stockAfter: 200, batchNumber: 'B-2027-01', userId: PHARM_ID });
    expect(await stockOf(d.drugId)).toBe(200);
    const [evt] = await outbox(pool, 'pharmacy.stock.received.v1');
    expect(evt.payload).toEqual({ movementId: res.body.data.movementId, drugId: d.drugId, quantity: 200, stockAfter: 200, receivedBy: PHARM_ID });
    expect((await outbox(pool, 'audit.recorded.v1')).map((r) => r.payload.action)).toContain('STOCK_RECEIVED');
  });

  it('adjustments and write-offs use signed quantities; stock never goes below 0 (SRS-BRL-12)', async () => {
    const d = await addDrug();
    await receive(d.drugId, 50);
    expect((await adjust(d.drugId, 'EXPIRED', -10)).body.data).toMatchObject({ movementType: 'EXPIRED', quantity: -10, stockAfter: 40 });
    expect((await adjust(d.drugId, 'ADJUSTED', 5)).body.data.stockAfter).toBe(45);
    expect((await adjust(d.drugId, 'DAMAGED', -5)).body.data.stockAfter).toBe(40);
    const tooMuch = await adjust(d.drugId, 'DAMAGED', -41);
    expect(tooMuch.status).toBe(422);
    expect(tooMuch.body.error).toMatchObject({
      code: 'ERR_BUSINESS_RULE', message: 'Cannot remove 41 of Amoxicillin 500mg: current stock is 40',
      details: { rule: 'SRS-BRL-12', drugId: d.drugId, currentStock: 40 },
    });
    expect((await adjust(d.drugId, 'EXPIRED', 3)).body.error.fields).toEqual([{ field: 'quantity', message: 'must be negative for EXPIRED and DAMAGED (stock removed)' }]);
    expect((await adjust(d.drugId, 'RECEIVED', 3)).body.error.fields[0].field).toBe('movementType');
    expect(await stockOf(d.drugId)).toBe(40);
    expect(await movementSum(d.drugId)).toBe(40); // current stock = sum of movements (FR-PHA-03)
  });

  it('inactive drugs take no stock movements', async () => {
    const d = await addDrug();
    await admin.patch(`/api/v1/drugs/${d.drugId}`, { isActive: false });
    const res = await receive(d.drugId, 10);
    expect(res.status).toBe(422);
    expect(res.body.error).toMatchObject({ code: 'ERR_BUSINESS_RULE', details: { rule: 'SM-PHA-03' } });
  });

  it('validates receive input; unknown drug is 404', async () => {
    const bad = await pharmacist.post('/api/v1/inventory/receive', { drugId: 'x', quantity: 0, reason: '' });
    expect(bad.body.error.fields.map((f) => f.field)).toEqual(['drugId', 'quantity', 'reason']);
    expect((await pharmacist.post('/api/v1/inventory/receive', { drugId: randomUUID(), quantity: 1, reason: 'r' })).status).toBe(404);
    expect((await pharmacist.post('/api/v1/inventory/receive', { drugId: randomUUID(), quantity: 2_000_000, reason: 'r' })).body.error.fields[0].message).toMatch(/1000000/);
  });

  it('concurrent write-offs are serialised: stock ends at exactly 0, never negative', async () => {
    const d = await addDrug();
    await receive(d.drugId, 10);
    const results = await Promise.all(Array.from({ length: 15 }, () => adjust(d.drugId, 'DAMAGED', -1)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(10);
    expect(results.filter((r) => r.status === 422)).toHaveLength(5);
    expect(await stockOf(d.drugId)).toBe(0);
    expect(await movementSum(d.drugId)).toBe(0);
  });

  it.each(['UPDATE stock_movement SET quantity = 1', 'DELETE FROM stock_movement', 'TRUNCATE stock_movement'])(
    'SRS-BRL-13: %s is refused by the database', async (sql) => {
      const d = await addDrug();
      await receive(d.drugId, 5);
      await expect(pool.query(sql)).rejects.toThrow(/immutable/);
    },
  );

  it('movement history: newest first, filters by type and date, paginated', async () => {
    const d = await addDrug();
    await receive(d.drugId, 50);
    await adjust(d.drugId, 'EXPIRED', -5);
    await adjust(d.drugId, 'ADJUSTED', 2);
    const all = await pharmacist.get(`/api/v1/inventory/${d.drugId}/movements`);
    expect(all.body.data).toMatchObject({ drugId: d.drugId, drugName: 'Amoxicillin 500mg', currentStock: 47, pagination: { total: 3 } });
    expect(all.body.data.items.map((m) => m.movementType)).toEqual(['ADJUSTED', 'EXPIRED', 'RECEIVED']);
    expect((await pharmacist.get(`/api/v1/inventory/${d.drugId}/movements?type=EXPIRED`)).body.data.items).toHaveLength(1);
    const future = encodeURIComponent(new Date(Date.now() + 60_000).toISOString());
    expect((await pharmacist.get(`/api/v1/inventory/${d.drugId}/movements?from=${future}`)).body.data.items).toEqual([]);
    expect((await pharmacist.get(`/api/v1/inventory/${d.drugId}/movements?type=LOST&from=x`)).body.error.fields.map((f) => f.field)).toEqual(['from', 'type']);
    expect((await pharmacist.get(`/api/v1/inventory/${randomUUID()}/movements`)).status).toBe(404);
  });
});

describe('inventory and low-stock alerts (INT-PHA-03, FR-PHA-04, TC-PHA-004)', () => {
  it('lists stock with the low-stock flag and filters', async () => {
    const amox = await addDrug(); // min 20
    const para = await addDrug({ drugName: 'Paracetamol 500mg', category: 'Analgesic', minimumStockLevel: 0 });
    const gone = await addDrug({ drugName: 'Old Drug', minimumStockLevel: 5 });
    await receive(amox.drugId, 20); // exactly at threshold → low
    await receive(para.drugId, 3); // threshold 0 → never low
    await admin.patch(`/api/v1/drugs/${gone.drugId}`, { isActive: false });

    const res = await pharmacist.get('/api/v1/inventory');
    expect(res.body.data.items.map((i) => [i.drugName, i.currentStock, i.isLowStock])).toEqual([
      ['Amoxicillin 500mg', 20, true], ['Paracetamol 500mg', 3, false],
    ]);
    expect((await pharmacist.get('/api/v1/inventory?lowStock=true')).body.data.items.map((i) => i.drugName)).toEqual(['Amoxicillin 500mg']);
    expect((await pharmacist.get('/api/v1/inventory?isActive=false')).body.data.items.map((i) => i.drugName)).toEqual(['Old Drug']);
    expect((await pharmacist.get('/api/v1/inventory?search=para&category=ANALGESIC')).body.data.pagination.total).toBe(1);
    expect((await pharmacist.get('/api/v1/inventory?pageSize=101&lowStock=maybe')).body.error.fields.map((f) => f.field)).toEqual(['pageSize', 'lowStock']);
  });

  it('raises pharmacy.stock.low.v1 once when a drug enters the low state, again after replenishment', async () => {
    const d = await addDrug(); // min 20
    await receive(d.drugId, 30);
    expect(await outbox(pool, 'pharmacy.stock.low.v1')).toHaveLength(0);
    await adjust(d.drugId, 'EXPIRED', -10); // 20 → low
    await adjust(d.drugId, 'EXPIRED', -5); // still low: no second alert
    const alerts = await outbox(pool, 'pharmacy.stock.low.v1');
    expect(alerts).toHaveLength(1);
    expect(alerts[0].payload).toEqual({ drugId: d.drugId, drugName: 'Amoxicillin 500mg', currentStock: 20, minimumStockLevel: 20, alertSentTo: ['PHARMACY', 'ADMIN'] });
    await receive(d.drugId, 100); // replenished
    await adjust(d.drugId, 'DAMAGED', -100); // 15 → low again
    expect(await outbox(pool, 'pharmacy.stock.low.v1')).toHaveLength(2);
  });

  it('raising the threshold above current stock raises the alert', async () => {
    const d = await addDrug({ minimumStockLevel: 0 });
    await receive(d.drugId, 10);
    await admin.patch(`/api/v1/drugs/${d.drugId}`, { minimumStockLevel: 10 });
    expect(await outbox(pool, 'pharmacy.stock.low.v1')).toHaveLength(1);
  });
});

describe('authentication and roles (NFR-SEC-02, security-privacy.md)', () => {
  it('401 without or with a bad token; restricted and unknown-role tokens are refused', async () => {
    expect((await request(app).get('/api/v1/inventory')).body.error.code).toBe('ERR_AUTH_REQUIRED');
    expect((await request(app).get('/api/v1/inventory').set('Authorization', 'Bearer nope')).body.error.code).toBe('ERR_TOKEN_INVALID');
    expect((await as(app, await tokenFor('ADMIN', { claims: { scope: 'password_change' } })).get('/api/v1/inventory')).status).toBe(401);
    expect((await as(app, await tokenFor('Pharmacist')).get('/api/v1/inventory')).status).toBe(401);
  });

  it.each(['NURSE', 'LABORATORY', 'CASHIER'])('%s has no Pharmacy access (403)', async (role) => {
    const other = as(app, await tokenFor(role));
    expect((await other.get('/api/v1/inventory')).status).toBe(403);
    expect((await other.get('/api/v1/drugs')).status).toBe(403);
    expect((await other.post('/api/v1/inventory/receive', {})).status).toBe(403);
  });

  it('a Doctor reads the formulary to prescribe, and nothing else (approved 2026-12-13)', async () => {
    const d = await addDrug();
    const doctor = as(app, await tokenFor('DOCTOR', { claims: { permissions: ['VIEW_FORMULARY'] } }));
    const list = await doctor.get('/api/v1/drugs?search=amox');
    expect(list.status).toBe(200);
    expect(list.body.data.items.map((item) => item.drugId)).toContain(d.drugId);
    expect(list.body.data.items[0]).not.toHaveProperty('currentStock');
    expect((await doctor.get(`/api/v1/drugs/${d.drugId}`)).status).toBe(200);
    expect((await doctor.get('/api/v1/drugs/categories')).status).toBe(200);
    expect((await doctor.post('/api/v1/drugs', amoxicillin({ drugName: 'Doctor-added' }))).status).toBe(403);
    expect((await doctor.patch(`/api/v1/drugs/${d.drugId}`, { unit: 'tablet' })).status).toBe(403);
    expect((await doctor.get('/api/v1/inventory')).status).toBe(403);
    expect((await doctor.get('/api/v1/prescriptions')).status).toBe(403);
  });

  it('a Doctor token without the signed formulary code, or with it denied, is refused', async () => {
    const without = as(app, await tokenFor('DOCTOR', { claims: { permissions: ['CREATE_PRESCRIPTION'] } }));
    expect((await without.get('/api/v1/drugs')).status).toBe(403);
    const denied = as(app, await tokenFor('DOCTOR', { claims: { permissions: ['VIEW_FORMULARY'], deniedPermissions: ['VIEW_FORMULARY'] } }));
    expect((await denied.get('/api/v1/drugs')).status).toBe(403);
  });

  it('a legacy-shaped Doctor token (no permissions claim) is refused all formulary reads; Pharmacy and Admin keep the role fallback', async () => {
    const d = await addDrug();
    const legacyDoctor = as(app, await tokenFor('DOCTOR'));
    expect((await legacyDoctor.get('/api/v1/drugs')).status).toBe(403);
    expect((await legacyDoctor.get('/api/v1/drugs/categories')).status).toBe(403);
    expect((await legacyDoctor.get(`/api/v1/drugs/${d.drugId}`)).status).toBe(403);
    expect((await as(app, await tokenFor('PHARMACY')).get('/api/v1/drugs')).status).toBe(200);
    expect((await as(app, await tokenFor('ADMIN')).get('/api/v1/drugs')).status).toBe(200);
  });

  it('Admin can receive stock too (security-privacy.md role table)', async () => {
    const d = await addDrug();
    expect((await receive(d.drugId, 5, admin)).status).toBe(201);
  });

  it('answers in French on request', async () => {
    const res = await request(app).get('/api/v1/inventory').set('Accept-Language', 'fr');
    expect(res.body.error.message).toBe('Authentification requise');
  });
});
