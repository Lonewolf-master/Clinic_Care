import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ACCESS_TOKEN_KEY } from './api';
import { PharmacyPage, drugBody, itemProgress, validateDrugDraft, wholeNumber, type PharmacyMode } from './PharmacyWorkspace';
import { PortalWorkspacePage } from './PortalPages';
import type { ApiOperationEntry } from './types';

const fetchMock = vi.fn<typeof fetch>();
const PATIENT_ID = '11111111-1111-4111-8111-111111111111';
const RX_ID = '22222222-2222-4222-8222-222222222222';
const AMOX = '33333333-3333-4333-8333-333333333333';
const PARA = '44444444-4444-4444-8444-444444444444';
// Default identity profiles (identity-service permissions/catalog.js).
const PHARMACIST = ['get', 'search', 'VIEW_PRESCRIPTIONS', 'DISPENSE', 'CANCEL_PRESCRIPTION', 'VIEW_FORMULARY', 'VIEW_INVENTORY', 'RECORD_STOCK_MOVEMENT'];
const ADMIN_FORMULARY = ['get', 'search', 'VIEW_FORMULARY', 'MANAGE_FORMULARY'];

const ok = (data: unknown, status = 200) => new Response(JSON.stringify({ status: 'success', data, meta: {} }), { status });
const fail = (status: number, code: string, message: string, extra: Record<string, unknown> = {}) =>
  new Response(JSON.stringify({ status: 'error', error: { code, message, ...extra } }), { status });
const page = (items: unknown[]) => ok({ items, pagination: { page: 1, pageSize: 20, total: items.length } });

const prescription = (overrides: Record<string, unknown> = {}) => ({
  prescriptionId: RX_ID, patientId: PATIENT_ID, patientName: 'Awa Diallo', encounterId: '55555555-5555-4555-8555-555555555555',
  prescribedBy: '66666666-6666-4666-8666-666666666666', prescribedAt: '2026-12-13T08:00:00.000Z', receivedAt: '2026-12-13T08:00:05.000Z',
  status: 'PENDING',
  items: [
    { drugId: AMOX, drugName: 'Amoxicillin', dosage: '500 mg', frequency: 'three times a day', duration: '7 days', route: 'oral', notes: null },
    { drugId: PARA, drugName: 'Paracetamol', dosage: '1 g', frequency: 'as needed', duration: null, route: 'oral', notes: 'Max 4 g a day' },
  ],
  dispenses: [], ...overrides,
});
const patient = { patientId: PATIENT_ID, firstName: 'Awa', lastName: 'Diallo', dateOfBirth: '1990-04-02', gender: 'FEMALE', medicalRecordNumber: 'MRN-00042' };
const stockRow = (drugId: string, drugName: string, currentStock: number, overrides: Record<string, unknown> = {}) => ({
  drugId, drugName, brandName: null, unit: 'tablet', category: 'Antibiotics', currentStock, minimumStockLevel: 10,
  isLowStock: currentStock <= 10, isActive: true, isControlledSubstance: false, ...overrides,
});
const drug = (overrides: Record<string, unknown> = {}) => ({
  drugId: AMOX, drugName: 'Amoxicillin', brandName: 'Amoxil', unit: 'capsule', category: 'Antibiotics', dosageForms: 'capsule',
  isControlledSubstance: false, minimumStockLevel: 20, isActive: true, ...overrides,
});

type Handler = (url: URL, init: RequestInit | undefined) => Response | undefined;
let handlers: Handler[] = [];
/** Answers by URL and method; unmatched requests fail the test loudly. */
function route(handler: Handler) { handlers.push(handler); }
function calls(method: string, pathPart: string) {
  return fetchMock.mock.calls
    .map(([input, init]) => ({ url: new URL(String(input), window.location.origin), method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined }))
    .filter((entry) => entry.method === method && entry.url.pathname.includes(pathPart));
}

function renderPage(mode: PharmacyMode, permissions = PHARMACIST, operations?: string[]) {
  return render(
    <MemoryRouter>
      <PharmacyPage language="en" mode={mode} permissions={permissions} operations={operations} backTo="/portals/pharmacy/work/dispensing" />
    </MemoryRouter>,
  );
}

/** The queue with one prescription, the patient record and the stock levels of both medicines. */
function routePrescription(record = prescription(), { stock = { [AMOX]: 50, [PARA]: 5 } as Record<string, number>, identity = ok(patient) } = {}) {
  route((url, init) => {
    const method = init?.method ?? 'GET';
    if (method === 'GET' && url.pathname === '/api/v1/prescriptions') return page([record]);
    if (method === 'GET' && url.pathname === `/api/v1/prescriptions/${RX_ID}`) return ok(record);
    if (method === 'GET' && url.pathname === `/api/v1/PatientServices/${PATIENT_ID}`) return identity.clone();
    if (method === 'GET' && url.pathname === '/api/v1/inventory') {
      const name = url.searchParams.get('search');
      const id = name === 'Amoxicillin' ? AMOX : PARA;
      return page(id in stock ? [stockRow(id, name ?? '', stock[id])] : []);
    }
    return undefined;
  });
}

async function openPrescription(permissions = PHARMACIST) {
  renderPage('queue', permissions);
  expect(await screen.findByText('Awa Diallo')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Open' }));
  await screen.findByRole('heading', { name: 'Prescribed medicines' });
}

beforeEach(() => {
  sessionStorage.clear();
  sessionStorage.setItem(ACCESS_TOKEN_KEY, 'staff-access-token');
  handlers = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input, init) => {
    const url = new URL(String(input), window.location.origin);
    for (const handler of [...handlers].reverse()) {
      const response = handler(url, init);
      if (response) return response;
    }
    throw new Error(`Unexpected request: ${init?.method ?? 'GET'} ${url.pathname}${url.search}`);
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('helpers', () => {
  it('marks a medicine complete only when its latest hand-over gave the full quantity (OD-PHA-001)', () => {
    const record = (quantityRequested: number, quantityDispensed: number, at: string) => ({
      dispenseId: at, drugId: AMOX, quantityRequested, quantityDispensed, dispensedBy: 'u', dispensedAt: at,
    });
    expect(itemProgress([record(30, 5, '1')]).get(AMOX)).toEqual({ given: 5, complete: false });
    expect(itemProgress([record(30, 5, '1'), record(25, 25, '2')]).get(AMOX)).toEqual({ given: 30, complete: true });
    expect(itemProgress([]).get(AMOX)).toBeUndefined();
  });

  it('accepts whole numbers in range only', () => {
    expect(wholeNumber('12', 1)).toBe(12);
    expect(wholeNumber(' 3 ', 1)).toBe(3);
    for (const bad of ['0', '-1', '1.5', 'abc', '', '1000001']) expect(wholeNumber(bad, 1)).toBeNull();
    expect(wholeNumber('0', 0)).toBe(0);
  });

  it('sends every field for a new medicine and only the changed ones for an edit', () => {
    const draft = { drugName: ' Amoxicillin ', brandName: '', unit: 'capsule', category: 'Antibiotics', dosageForms: 'capsule', minimumStockLevel: '20', isControlledSubstance: false };
    expect(drugBody(draft)).toEqual({ drugName: 'Amoxicillin', unit: 'capsule', category: 'Antibiotics', dosageForms: 'capsule', minimumStockLevel: 20, isControlledSubstance: false });
    expect(drugBody({ ...draft, brandName: 'Amoxil', minimumStockLevel: '30' }, drug())).toEqual({ minimumStockLevel: 30 });
    expect(drugBody({ ...draft, brandName: '' }, drug())).toEqual({ brandName: null });
  });

  it('validates the medicine form', () => {
    const errors = validateDrugDraft({ drugName: '', brandName: '', unit: '', category: 'x'.repeat(101), dosageForms: 'tablet', minimumStockLevel: '-1', isControlledSubstance: false },
      { required: 'Required.', tooLong: (max: number) => `max ${max}`, levelInvalid: 'level' } as never);
    expect(errors).toEqual({ drugName: 'Required.', unit: 'Required.', category: 'max 100', minimumStockLevel: 'level' });
  });
});

describe('prescription queue and dispensing', () => {
  it('lists waiting prescriptions oldest first and filters by status', async () => {
    routePrescription();
    renderPage('queue');
    expect(await screen.findByText('Awa Diallo')).toBeTruthy();
    expect(screen.getByText('Amoxicillin, Paracetamol')).toBeTruthy();
    expect(calls('GET', '/api/v1/prescriptions')[0].url.searchParams.get('status')).toBe('PENDING');
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'PARTIALLY_DISPENSED' } });
    await waitFor(() => expect(calls('GET', '/api/v1/prescriptions').at(-1)?.url.searchParams.get('status')).toBe('PARTIALLY_DISPENSED'));
  });

  it('does not read patient records to fill the queue; a missing name shows the short patient ID', async () => {
    routePrescription(prescription({ patientName: null }));
    renderPage('queue');
    expect(await screen.findByText('Name not on prescription')).toBeTruthy();
    expect(screen.getByText(PATIENT_ID.slice(0, 8))).toBeTruthy();
    expect(calls('GET', '/api/v1/PatientServices/')).toHaveLength(0);
    // Opening the prescription reads the record, for the identity check.
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(await screen.findByText('MRN-00042')).toBeTruthy();
    expect(calls('GET', '/api/v1/PatientServices/')).toHaveLength(1);
  });

  it('keeps cancellation locked while a hand-over is in flight, and the reverse', async () => {
    routePrescription();
    let answerDispense: (response: Response) => void = () => undefined;
    let answerCancel: (response: Response) => void = () => undefined;
    const fallback = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, init) => {
      const path = String(input);
      if (init?.method === 'POST' && path.endsWith('/dispense')) return new Promise<Response>((resolve) => { answerDispense = resolve; });
      if (init?.method === 'POST' && path.endsWith('/cancel')) return new Promise<Response>((resolve) => { answerCancel = resolve; });
      return fallback(input, init);
    });
    await openPrescription();
    await screen.findByText('MRN-00042');
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Duplicate' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel prescription' }));
    fireEvent.click(screen.getByLabelText(/^Amoxicillin/));
    fireEvent.change(screen.getByLabelText('Quantity — Amoxicillin'), { target: { value: '3' } });
    fireEvent.click(screen.getByLabelText(/I have checked the patient’s identity/));
    fireEvent.click(screen.getByRole('button', { name: 'Hand over' }));
    await waitFor(() => expect((screen.getByRole('button', { name: 'Confirm cancellation' }) as HTMLButtonElement).disabled).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm cancellation' }));
    expect(calls('POST', '/cancel')).toHaveLength(0);
    // A failed hand-over releases the lock without reloading.
    answerDispense(fail(503, 'ERR_UNAVAILABLE', 'Service unavailable'));
    expect(await screen.findByText('Service unavailable')).toBeTruthy();
    await waitFor(() => expect((screen.getByRole('button', { name: 'Confirm cancellation' }) as HTMLButtonElement).disabled).toBe(false));

    fireEvent.click(screen.getByRole('button', { name: 'Confirm cancellation' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Hand over' }).closest('fieldset')?.disabled).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Hand over' }));
    expect(calls('POST', '/dispense')).toHaveLength(1);
    answerCancel(fail(422, 'ERR_BUSINESS_RULE', 'Not cancellable', { details: { rule: 'OD-PHA-004', status: 'PARTIALLY_DISPENSED' } }));
    expect(await screen.findByText('This prescription can no longer be changed this way. It has been reloaded.')).toBeTruthy();
  });

  it('shows the patient, each medicine with its stock, and requires the identity check before handing over', async () => {
    routePrescription();
    await openPrescription();
    expect(await screen.findByText('MRN-00042')).toBeTruthy();
    const table = screen.getByRole('heading', { name: 'Prescribed medicines' }).closest('section') as HTMLElement;
    await waitFor(() => expect(within(table).getByText('50')).toBeTruthy());
    expect(within(table).getByText('500 mg · three times a day · 7 days · oral')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Hand over' }));
    expect(await screen.findByText('Tick at least one medicine to hand over.')).toBeTruthy();
    expect(screen.getByText('Confirm that you have checked the patient’s identity.')).toBeTruthy();
    expect(calls('POST', '/dispense')).toHaveLength(0);
  });

  it('hands over the ticked medicines with their quantities and reports partial and out-of-stock items', async () => {
    routePrescription();
    route((url, init) => (init?.method === 'POST' && url.pathname.endsWith('/dispense') ? ok({
      prescriptionId: RX_ID, status: 'PARTIALLY_DISPENSED', dispensedAt: '2026-12-13T09:00:00.000Z', dispensedBy: 'p',
      items: [{ dispenseId: 'd1', drugId: AMOX, drugName: 'Amoxicillin', quantityRequested: 21, quantityDispensed: 21, stockAfter: 29 }],
      rejected: [{ drugId: PARA, drugName: 'Paracetamol', currentStock: 0, reason: 'ZERO_STOCK' }],
    }) : undefined));
    await openPrescription();
    await screen.findByText('MRN-00042');

    fireEvent.click(screen.getByLabelText(/^Amoxicillin/));
    fireEvent.change(screen.getByLabelText('Quantity — Amoxicillin'), { target: { value: '21' } });
    fireEvent.change(screen.getByLabelText('Batch number (optional) — Amoxicillin'), { target: { value: 'B-778' } });
    fireEvent.click(screen.getByLabelText(/^Paracetamol/));
    fireEvent.change(screen.getByLabelText('Quantity — Paracetamol'), { target: { value: '8' } });
    // Paracetamol: 5 in stock, 8 asked → the partial hand-over is announced before submitting.
    expect(await screen.findByText('Only 5 in stock: 5 will be handed over and this medicine stays open.')).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/I have checked the patient’s identity \(name and date of birth\)/));
    fireEvent.click(screen.getByRole('button', { name: 'Hand over' }));

    expect(await screen.findByText('Amoxicillin: 21 handed over.')).toBeTruthy();
    expect(screen.getByText('Paracetamol: not handed over, out of stock.')).toBeTruthy();
    expect(calls('POST', '/dispense')[0].body).toEqual({
      items: [{ drugId: AMOX, quantityDispensed: 21, batchNumber: 'B-778' }, { drugId: PARA, quantityDispensed: 8 }],
    });
  });

  it('refuses a quantity that is not a whole number of at least 1', async () => {
    routePrescription();
    await openPrescription();
    await screen.findByText('MRN-00042');
    fireEvent.click(screen.getByLabelText(/^Amoxicillin/));
    fireEvent.change(screen.getByLabelText('Quantity — Amoxicillin'), { target: { value: '1.5' } });
    fireEvent.click(screen.getByLabelText(/I have checked the patient’s identity/));
    fireEvent.click(screen.getByRole('button', { name: 'Hand over' }));
    expect(await screen.findByText(/Enter a whole number from 1 to/)).toBeTruthy();
    expect(calls('POST', '/dispense')).toHaveLength(0);
  });

  it('warns when a ticked medicine is out of stock', async () => {
    routePrescription(prescription(), { stock: { [AMOX]: 0, [PARA]: 5 } });
    await openPrescription();
    await screen.findByText('MRN-00042');
    fireEvent.click(screen.getByLabelText(/^Amoxicillin/));
    expect(await screen.findByText('Out of stock: this medicine will not be handed over and stays open.')).toBeTruthy();
  });

  it('offers only medicines still to hand over, and nothing once the prescription is dispensed', async () => {
    const partial = prescription({
      status: 'PARTIALLY_DISPENSED',
      dispenses: [{ dispenseId: 'd1', drugId: AMOX, quantityRequested: 21, quantityDispensed: 21, batchNumber: null, dispensedBy: 'p', dispensedAt: '2026-12-13T09:00:00.000Z' }],
    });
    routePrescription(partial);
    await openPrescription();
    await screen.findByText('MRN-00042');
    expect(screen.queryByLabelText(/^Amoxicillin/)).toBeNull();
    expect(screen.getByLabelText(/^Paracetamol/)).toBeTruthy();
    expect(screen.getByText('Complete')).toBeTruthy();
    // A partly dispensed prescription cannot be cancelled (OD-PHA-004).
    expect(screen.queryByRole('heading', { name: 'Cancel this prescription' })).toBeNull();

    cleanup();
    handlers = [];
    routePrescription(prescription({ status: 'DISPENSED', dispenses: partial.dispenses }));
    await openPrescription();
    await screen.findByText('MRN-00042');
    expect(screen.queryByRole('button', { name: 'Hand over' })).toBeNull();
  });

  it('uses the fallback identity wording when the patient record cannot be read', async () => {
    routePrescription(prescription(), { identity: fail(404, 'ERR_NOT_FOUND', 'Not found') });
    await openPrescription();
    expect(await screen.findByText(/The patient record could not be loaded/)).toBeTruthy();
    expect(screen.getByText('Name on the prescription')).toBeTruthy();
    expect(screen.getByLabelText('I have checked the patient’s identity with their card or another record.')).toBeTruthy();
  });

  it('reloads with an explanation when pharmacy-service refuses the step (SM-PHA-01)', async () => {
    routePrescription();
    route((url, init) => (init?.method === 'POST' && url.pathname.endsWith('/dispense')
      ? fail(422, 'ERR_BUSINESS_RULE', 'Not dispensable', { details: { rule: 'SM-PHA-01', status: 'CANCELLED' } }) : undefined));
    await openPrescription();
    await screen.findByText('MRN-00042');
    fireEvent.click(screen.getByLabelText(/^Amoxicillin/));
    fireEvent.change(screen.getByLabelText('Quantity — Amoxicillin'), { target: { value: '3' } });
    fireEvent.click(screen.getByLabelText(/I have checked the patient’s identity/));
    const before = calls('GET', `/api/v1/prescriptions/${RX_ID}`).length;
    fireEvent.click(screen.getByRole('button', { name: 'Hand over' }));
    expect(await screen.findByText('This prescription can no longer be changed this way. It has been reloaded.')).toBeTruthy();
    await waitFor(() => expect(calls('GET', `/api/v1/prescriptions/${RX_ID}`).length).toBeGreaterThan(before));
  });

  it('cancels a waiting prescription only after a reason and a second confirmation', async () => {
    routePrescription();
    route((url, init) => (init?.method === 'POST' && url.pathname.endsWith('/cancel') ? ok({ ...prescription(), status: 'CANCELLED' }) : undefined));
    await openPrescription();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel prescription' }));
    expect(await screen.findByText('Enter a reason.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Duplicate prescription' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel prescription' }));
    expect(screen.getByText(/nothing more can be handed over/)).toBeTruthy();
    expect(calls('POST', '/cancel')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm cancellation' }));
    expect(await screen.findByText('The prescription was cancelled.')).toBeTruthy();
    expect(calls('POST', '/cancel')[0].body).toEqual({ reason: 'Duplicate prescription' });
  });

  it('reloads when the cancellation is refused because the prescription moved on (OD-PHA-004)', async () => {
    routePrescription();
    route((url, init) => (init?.method === 'POST' && url.pathname.endsWith('/cancel')
      ? fail(422, 'ERR_BUSINESS_RULE', 'Not cancellable', { details: { rule: 'OD-PHA-004', status: 'PARTIALLY_DISPENSED' } }) : undefined));
    await openPrescription();
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Duplicate' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel prescription' }));
    const before = calls('GET', `/api/v1/prescriptions/${RX_ID}`).length;
    fireEvent.click(screen.getByRole('button', { name: 'Confirm cancellation' }));
    expect(await screen.findByText('This prescription can no longer be changed this way. It has been reloaded.')).toBeTruthy();
    await waitFor(() => expect(calls('GET', `/api/v1/prescriptions/${RX_ID}`).length).toBeGreaterThan(before));
  });

  it('shows an Admin with queue access no hand-over form (Admin does not dispense)', async () => {
    routePrescription();
    await openPrescription(['get', 'VIEW_PRESCRIPTIONS', 'CANCEL_PRESCRIPTION', 'VIEW_INVENTORY']);
    await screen.findByText('MRN-00042');
    expect(screen.queryByRole('button', { name: 'Hand over' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cancel prescription' })).toBeTruthy();
  });
});

describe('stock', () => {
  function routeStock(current = 8) {
    route((url, init) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET' && url.pathname === '/api/v1/drugs/categories') return ok({ items: [{ category: 'Antibiotics', drugCount: 1 }] });
      if (method === 'GET' && url.pathname === '/api/v1/inventory') return page([stockRow(AMOX, 'Amoxicillin', current)]);
      if (method === 'GET' && url.pathname === `/api/v1/inventory/${AMOX}/movements`) {
        return ok({ drugId: AMOX, drugName: 'Amoxicillin', currentStock: current, items: [
          { movementId: 'm1', drugId: AMOX, movementType: 'RECEIVED', quantity: 20, stockAfter: 20, reason: 'Delivery', batchNumber: 'B1', userId: 'u', movedAt: '2026-12-12T08:00:00.000Z' },
          { movementId: 'm2', drugId: AMOX, movementType: 'DISPENSED', quantity: -8, stockAfter: 12, reason: 'Dispensed via prescription', batchNumber: null, userId: 'u', movedAt: '2026-12-13T08:00:00.000Z' },
        ], pagination: { page: 1, pageSize: 20, total: 2 } });
      }
      if (method === 'POST' && (url.pathname === '/api/v1/inventory/receive' || url.pathname === '/api/v1/inventory/adjust')) return ok({}, 201);
      return undefined;
    });
  }

  it('lists stock with low-stock flags and filters', async () => {
    routeStock();
    renderPage('stock');
    expect(await screen.findByText('Amoxicillin')).toBeTruthy();
    expect(screen.getByText('Low')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Low stock only'));
    await waitFor(() => expect(calls('GET', '/api/v1/inventory').at(-1)?.url.searchParams.get('lowStock')).toBe('true'));
    fireEvent.click(screen.getByLabelText('Show withdrawn medicines'));
    await waitFor(() => expect(calls('GET', '/api/v1/inventory').at(-1)?.url.searchParams.get('isActive')).toBe('false'));
  });

  it('shows the history and records a delivery', async () => {
    routeStock();
    renderPage('stock');
    fireEvent.click(await screen.findByRole('button', { name: 'Open' }));
    expect(await screen.findByText('+20')).toBeTruthy();
    expect(screen.getByText('-8')).toBeTruthy();
    const form = screen.getByRole('form', { name: 'Record a delivery' });
    fireEvent.change(within(form).getByLabelText('Quantity'), { target: { value: '100' } });
    fireEvent.change(within(form).getByLabelText('Reason'), { target: { value: 'Supplier delivery 42' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Record delivery' }));
    expect(await screen.findByText('Delivery recorded.')).toBeTruthy();
    expect(calls('POST', '/inventory/receive')[0].body).toEqual({ drugId: AMOX, quantity: 100, reason: 'Supplier delivery 42' });
  });

  it('records a write-off as a negative change and never below zero', async () => {
    routeStock(12);
    renderPage('stock');
    fireEvent.click(await screen.findByRole('button', { name: 'Open' }));
    await screen.findByText('+20');
    const form = screen.getByRole('form', { name: 'Record a correction or write-off' });
    fireEvent.change(within(form).getByLabelText('What happened'), { target: { value: 'EXPIRED' } });
    fireEvent.change(within(form).getByLabelText(/^Quantity removed/), { target: { value: '13' } });
    fireEvent.change(within(form).getByLabelText('Reason'), { target: { value: 'Expired 2026-11' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Record' }));
    expect(await screen.findByText('Only 12 in stock: stock cannot go below zero.')).toBeTruthy();
    expect(calls('POST', '/inventory/adjust')).toHaveLength(0);
    fireEvent.change(within(form).getByLabelText(/^Quantity removed/), { target: { value: '4' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Record' }));
    expect(await screen.findByText('Recorded.')).toBeTruthy();
    expect(calls('POST', '/inventory/adjust')[0].body).toEqual({ drugId: AMOX, movementType: 'EXPIRED', quantity: -4, reason: 'Expired 2026-11' });
  });

  it('records a count correction that adds stock', async () => {
    routeStock(12);
    renderPage('stock');
    fireEvent.click(await screen.findByRole('button', { name: 'Open' }));
    await screen.findByText('+20');
    const form = screen.getByRole('form', { name: 'Record a correction or write-off' });
    fireEvent.change(within(form).getByLabelText('Direction'), { target: { value: 'add' } });
    fireEvent.change(within(form).getByLabelText('Quantity'), { target: { value: '3' } });
    fireEvent.change(within(form).getByLabelText('Reason'), { target: { value: 'Recount' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Record' }));
    await screen.findByText('Recorded.');
    expect(calls('POST', '/inventory/adjust')[0].body).toEqual({ drugId: AMOX, movementType: 'ADJUSTED', quantity: 3, reason: 'Recount' });
  });

  it('takes one stock movement at a time and releases the other form when it fails', async () => {
    routeStock(12);
    let failReceive: (response: Response) => void = () => undefined;
    renderPage('stock');
    fireEvent.click(await screen.findByRole('button', { name: 'Open' }));
    await screen.findByText('+20');
    const pendingReceive = new Promise<Response>((resolve) => { failReceive = resolve; });
    const fallback = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, init) => (init?.method === 'POST' && String(input).endsWith('/inventory/receive') ? pendingReceive : fallback(input, init)));
    const receive = screen.getByRole('form', { name: 'Record a delivery' });
    const adjust = screen.getByRole('form', { name: 'Record a correction or write-off' });
    fireEvent.change(within(receive).getByLabelText('Quantity'), { target: { value: '5' } });
    fireEvent.change(within(receive).getByLabelText('Reason'), { target: { value: 'Delivery' } });
    fireEvent.click(within(receive).getByRole('button', { name: 'Record delivery' }));
    await waitFor(() => expect((within(adjust).getByRole('button', { name: 'Record' }) as HTMLButtonElement).closest('fieldset')?.disabled).toBe(true));
    failReceive(fail(503, 'ERR_UNAVAILABLE', 'Service unavailable'));
    expect(await within(receive).findByText('Service unavailable')).toBeTruthy();
    expect(within(adjust).getByRole('button', { name: 'Record' }).closest('fieldset')?.disabled).toBe(false);
    expect(calls('POST', '/inventory/adjust')).toHaveLength(0);
  });

  it('opens a list whose detail or history operation is missing from the contract', async () => {
    routePrescription();
    renderPage('queue', PHARMACIST, ['get /api/v1/prescriptions']);
    expect(await screen.findByText('Awa Diallo')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open' })).toBeNull();
    cleanup();

    routeStock();
    renderPage('stock', PHARMACIST, ['get /api/v1/inventory', 'post /api/v1/inventory/receive']);
    fireEvent.click(await screen.findByRole('button', { name: 'Open' }));
    expect(screen.getByRole('form', { name: 'Record a delivery' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Stock history' })).toBeNull();
    expect(calls('GET', '/movements')).toHaveLength(0);
  });

  it('offers only the stock steps present in the loaded contract', async () => {
    routeStock();
    renderPage('stock', PHARMACIST, ['get /api/v1/inventory', 'get /api/v1/inventory/{drugId}/movements', 'post /api/v1/inventory/receive']);
    fireEvent.click(await screen.findByRole('button', { name: 'Open' }));
    await screen.findByText('+20');
    expect(screen.getByRole('form', { name: 'Record a delivery' })).toBeTruthy();
    expect(screen.queryByRole('form', { name: 'Record a correction or write-off' })).toBeNull();
    // The category filter is hidden too: its operation is not in this contract.
    expect(calls('GET', '/api/v1/drugs/categories')).toHaveLength(0);
  });

  it('shows the history read-only without RECORD_STOCK_MOVEMENT', async () => {
    routeStock();
    renderPage('stock', ['VIEW_INVENTORY', 'VIEW_FORMULARY']);
    fireEvent.click(await screen.findByRole('button', { name: 'Open' }));
    await screen.findByText('+20');
    expect(screen.queryByRole('form', { name: 'Record a delivery' })).toBeNull();
  });
});

describe('formulary', () => {
  function routeFormulary(items = [drug()]) {
    route((url, init) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET' && url.pathname === '/api/v1/drugs/categories') return ok({ items: [{ category: 'Antibiotics', drugCount: 1 }] });
      if (method === 'GET' && url.pathname === '/api/v1/drugs') return page(items);
      if ((method === 'POST' && url.pathname === '/api/v1/drugs') || (method === 'PATCH' && url.pathname === `/api/v1/drugs/${AMOX}`)) return ok(drug());
      return undefined;
    });
  }

  it('is read-only for pharmacy staff', async () => {
    routeFormulary();
    renderPage('formulary');
    expect(await screen.findByText('Amoxicillin')).toBeTruthy();
    expect(screen.getByText('You can view the formulary. Only an Admin can change it.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a medicine' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('offers adding a medicine only when its operation is in the contract', async () => {
    routeFormulary();
    renderPage('formulary', ADMIN_FORMULARY, ['get /api/v1/drugs', 'get /api/v1/drugs/categories', 'patch /api/v1/drugs/{id}']);
    expect(await screen.findByRole('button', { name: 'Edit' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a medicine' })).toBeNull();
  });

  it('lets an Admin add a medicine', async () => {
    routeFormulary();
    renderPage('formulary', ADMIN_FORMULARY);
    fireEvent.click(await screen.findByRole('button', { name: 'Add a medicine' }));
    const form = screen.getByRole('form', { name: 'Add a medicine' });
    fireEvent.change(within(form).getByLabelText('Medicine name'), { target: { value: 'Metformin' } });
    fireEvent.change(within(form).getByLabelText('Category'), { target: { value: 'Antidiabetics' } });
    fireEvent.change(within(form).getByLabelText('Unit'), { target: { value: 'tablet' } });
    fireEvent.change(within(form).getByLabelText('Dosage forms'), { target: { value: 'tablet' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved.')).toBeTruthy();
    expect(calls('POST', '/api/v1/drugs')[0].body).toEqual({
      drugName: 'Metformin', unit: 'tablet', category: 'Antidiabetics', dosageForms: 'tablet', minimumStockLevel: 0, isControlledSubstance: false,
    });
  });

  it('sends only the changed fields when an Admin edits, and confirms before withdrawing', async () => {
    routeFormulary();
    renderPage('formulary', ADMIN_FORMULARY);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const form = screen.getByRole('form', { name: 'Edit' });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    expect(await within(form).findByText('Nothing has changed.')).toBeTruthy();
    fireEvent.change(within(form).getByLabelText('Low-stock alert level'), { target: { value: '30' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved.');
    expect(calls('PATCH', `/api/v1/drugs/${AMOX}`)[0].body).toEqual({ minimumStockLevel: 30 });

    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw' }));
    expect(screen.getByText(/It is never deleted and can be reactivated/)).toBeTruthy();
    expect(calls('PATCH', `/api/v1/drugs/${AMOX}`)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(calls('PATCH', `/api/v1/drugs/${AMOX}`)).toHaveLength(2));
    expect(calls('PATCH', `/api/v1/drugs/${AMOX}`)[1].body).toEqual({ isActive: false });
  });
});

describe('pharmacy portal access', () => {
  const paths: Array<[ApiOperationEntry['method'], string]> = [
    ['get', '/api/v1/prescriptions'], ['get', '/api/v1/prescriptions/{id}'], ['post', '/api/v1/prescriptions/{id}/dispense'],
    ['post', '/api/v1/prescriptions/{id}/cancel'], ['get', '/api/v1/inventory'], ['post', '/api/v1/inventory/receive'],
    ['post', '/api/v1/inventory/adjust'], ['get', '/api/v1/inventory/{drugId}/movements'], ['get', '/api/v1/drugs'],
    ['get', '/api/v1/drugs/categories'], ['get', '/api/v1/drugs/{id}'], ['patch', '/api/v1/drugs/{id}'],
    ['get', '/api/v1/reports/operations/pharmacy'],
  ];
  const operations: ApiOperationEntry[] = paths.map(([method, path]) => ({
    method, path, operation: { summary: 'Pharmacy', 'x-decision-status': 'proposed' }, module: 'M5 — Pharmacy',
  }));

  function renderWorkspace(permissions: string[], path: string, activeRole = 'PHARMACY') {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/portals/:portalId/work/:areaId" element={<PortalWorkspacePage language="en" operations={operations} contractAvailable permissions={permissions} activeRole={activeRole} />} />
        </Routes>
      </MemoryRouter>,
    );
  }
  const card = (title: string) => screen.getByRole('heading', { name: title }).closest('article') as HTMLElement;

  it('links the dispensing and stock actions to the workspace; the pharmacy report keeps the generic form', () => {
    renderWorkspace(PHARMACIST, '/portals/pharmacy/work/dispensing');
    expect(within(card('Dispense a prescription')).getByRole('link').getAttribute('href')).toBe('/portals/pharmacy/work/dispensing?tab=dispense');
    cleanup();
    renderWorkspace([...PHARMACIST, 'REPORT_PHARMACY'], '/portals/pharmacy/work/stock');
    expect(within(card('Stock overview')).getByRole('link').getAttribute('href')).toBe('/portals/pharmacy/work/stock?tab=inventory');
    expect(within(card('Medicine catalogue')).getByRole('link').getAttribute('href')).toBe('/portals/pharmacy/work/stock?tab=formulary');
    expect(within(card('Pharmacy dispensing report')).getByRole('link').getAttribute('href')).toContain('tab=workflow');
  });

  it('opens the workspace from a link and refuses it without the permission', async () => {
    route((url) => (url.pathname === '/api/v1/prescriptions' ? page([]) : undefined));
    renderWorkspace(PHARMACIST, '/portals/pharmacy/work/dispensing?tab=dispense');
    expect(await screen.findByRole('heading', { name: 'Prescription queue', level: 1 })).toBeTruthy();
    cleanup();
    // An Admin cannot dispense (DISPENSE is PHARMACY only).
    renderWorkspace(['VIEW_PRESCRIPTIONS', 'CANCEL_PRESCRIPTION', 'MANAGE_FORMULARY', 'VIEW_FORMULARY'], '/portals/pharmacy/work/dispensing?tab=dispense', 'ADMIN');
    expect(screen.getByText(/not found/i)).toBeTruthy();
  });

  it('sends a typed generic-form address for a pharmacy action to the workspace', async () => {
    route((url) => (url.pathname === '/api/v1/inventory' ? page([]) : undefined));
    renderWorkspace(PHARMACIST, '/portals/pharmacy/work/stock?tab=workflow&action=stock-adjust');
    expect(await screen.findByRole('heading', { name: 'Stock', level: 1 })).toBeTruthy();
  });

  describe('writes without the matching read code (by ID, no record read)', () => {
    const OTHER = '77777777-7777-4777-8777-777777777777';

    it('never offers dispensing without VIEW_PRESCRIPTIONS', () => {
      renderWorkspace(['DISPENSE'], '/portals/pharmacy/work/dispensing');
      expect(screen.queryByRole('heading', { name: 'Dispense a prescription' })).toBeNull();
      cleanup();
      renderWorkspace(['DISPENSE'], '/portals/pharmacy/work/dispensing?tab=dispense');
      expect(screen.getByText(/not found/i)).toBeTruthy();
    });

    it('cancels a prescription by ID after a reason and a confirmation, and explains a refusal', async () => {
      route((url, init) => {
        if (init?.method !== 'POST' || !url.pathname.endsWith('/cancel')) return undefined;
        return url.pathname.includes(OTHER)
          ? fail(422, 'ERR_BUSINESS_RULE', 'Not cancellable', { details: { rule: 'OD-PHA-004', status: 'DISPENSED' } })
          : ok({ prescriptionId: RX_ID, status: 'CANCELLED' });
      });
      renderWorkspace(['CANCEL_PRESCRIPTION'], '/portals/pharmacy/work/dispensing', 'ADMIN');
      expect(within(card('Cancel a prescription')).getByRole('link').getAttribute('href')).toBe('/portals/pharmacy/work/dispensing?tab=prescription-cancel');
      cleanup();
      renderWorkspace(['CANCEL_PRESCRIPTION'], '/portals/pharmacy/work/dispensing?tab=prescription-cancel', 'ADMIN');
      expect(screen.getByText(/cannot read these records/)).toBeTruthy();
      fireEvent.change(screen.getByLabelText('Prescription ID'), { target: { value: 'not-an-id' } });
      fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Duplicate' } });
      fireEvent.click(screen.getByRole('button', { name: 'Cancel prescription' }));
      expect(screen.getByText('Enter a valid ID (UUID).')).toBeTruthy();
      fireEvent.change(screen.getByLabelText('Prescription ID'), { target: { value: RX_ID } });
      fireEvent.click(screen.getByRole('button', { name: 'Cancel prescription' }));
      expect(calls('POST', '/cancel')).toHaveLength(0);
      fireEvent.click(screen.getByRole('button', { name: 'Confirm cancellation' }));
      expect(await screen.findByText('The prescription was cancelled.')).toBeTruthy();
      expect(calls('POST', '/cancel')[0].url.pathname).toBe(`/api/v1/prescriptions/${RX_ID}/cancel`);
      expect(calls('POST', '/cancel')[0].body).toEqual({ reason: 'Duplicate' });

      fireEvent.change(screen.getByLabelText('Prescription ID'), { target: { value: OTHER } });
      fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Duplicate' } });
      fireEvent.click(screen.getByRole('button', { name: 'Cancel prescription' }));
      fireEvent.click(screen.getByRole('button', { name: 'Confirm cancellation' }));
      expect(await screen.findByText(/only a prescription that is still waiting can be cancelled/)).toBeTruthy();
      // Nothing is read: no prescription, queue or patient request.
      expect(fetchMock.mock.calls.every(([, init]) => init?.method === 'POST')).toBe(true);
    });

    it('records a delivery and a write-off by medicine ID; the service enforces the zero floor', async () => {
      route((url, init) => {
        if (init?.method !== 'POST' || !url.pathname.startsWith('/api/v1/inventory/')) return undefined;
        const body = JSON.parse(String(init.body));
        // pharmacy-service refuses a movement that would take stock below zero (STOCK_NEGATIVE, SRS-BRL-12).
        return body.quantity < -30
          ? fail(422, 'ERR_BUSINESS_RULE', 'Cannot remove 500 of Amoxicillin: current stock is 30', { details: { rule: 'SRS-BRL-12', drugId: AMOX, currentStock: 30 } })
          : ok({}, 201);
      });
      renderWorkspace(['RECORD_STOCK_MOVEMENT'], '/portals/pharmacy/work/stock?tab=stock-receive');
      const receive = screen.getByRole('form', { name: 'Record a delivery' });
      fireEvent.change(within(receive).getByLabelText('Medicine ID'), { target: { value: AMOX } });
      fireEvent.change(within(receive).getByLabelText('Quantity'), { target: { value: '40' } });
      fireEvent.change(within(receive).getByLabelText('Reason'), { target: { value: 'Delivery 9' } });
      fireEvent.click(within(receive).getByRole('button', { name: 'Record delivery' }));
      expect(await screen.findByText('Delivery recorded.')).toBeTruthy();
      expect(calls('POST', '/inventory/receive')[0].body).toEqual({ drugId: AMOX, quantity: 40, reason: 'Delivery 9' });
      cleanup();

      renderWorkspace(['RECORD_STOCK_MOVEMENT'], '/portals/pharmacy/work/stock?tab=stock-adjust');
      const adjust = screen.getByRole('form', { name: 'Record a correction or write-off' });
      fireEvent.change(within(adjust).getByLabelText('What happened'), { target: { value: 'DAMAGED' } });
      fireEvent.change(within(adjust).getByLabelText(/^Quantity removed/), { target: { value: '500' } });
      fireEvent.change(within(adjust).getByLabelText('Reason'), { target: { value: 'Broken box' } });
      fireEvent.click(within(adjust).getByRole('button', { name: 'Record' }));
      expect(await within(adjust).findByText('Enter a valid ID (UUID).')).toBeTruthy();
      fireEvent.change(within(adjust).getByLabelText(/^Medicine ID/), { target: { value: AMOX } });
      fireEvent.click(within(adjust).getByRole('button', { name: 'Record' }));
      expect(await within(adjust).findByText('Cannot remove 500 of Amoxicillin: current stock is 30')).toBeTruthy();
      expect(calls('POST', '/inventory/adjust')[0].body).toEqual({ drugId: AMOX, movementType: 'DAMAGED', quantity: -500, reason: 'Broken box' });
      // The refusal leaves the form usable: correct the quantity and send again.
      fireEvent.change(within(adjust).getByLabelText(/^Quantity removed/), { target: { value: '30' } });
      fireEvent.click(within(adjust).getByRole('button', { name: 'Record' }));
      expect(await screen.findByText('Recorded.')).toBeTruthy();
      expect(calls('POST', '/inventory/adjust')[1].body).toEqual({ drugId: AMOX, movementType: 'DAMAGED', quantity: -30, reason: 'Broken box' });
      expect(calls('GET', '/api/v1/inventory')).toHaveLength(0);
    });

    it('updates a medicine by ID for an Admin without formulary read access, confirming a withdrawal', async () => {
      route((url, init) => (init?.method === 'PATCH' && url.pathname === `/api/v1/drugs/${AMOX}` ? ok(drug()) : undefined));
      renderWorkspace(['MANAGE_FORMULARY'], '/portals/pharmacy/work/stock?tab=drug-update', 'ADMIN');
      const form = screen.getByRole('form', { name: 'Update a medicine by ID' });
      fireEvent.change(within(form).getByLabelText('Medicine ID'), { target: { value: AMOX } });
      fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
      expect(await within(form).findByText('Nothing has changed.')).toBeTruthy();
      fireEvent.change(within(form).getByLabelText('Low-stock alert level'), { target: { value: '25' } });
      fireEvent.change(within(form).getByLabelText('Formulary status'), { target: { value: 'withdraw' } });
      fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
      expect(screen.getByText(/Withdraw this medicine\?/)).toBeTruthy();
      expect(calls('PATCH', '/api/v1/drugs/')).toHaveLength(0);
      fireEvent.click(within(form).getByRole('button', { name: 'Confirm' }));
      expect(await screen.findByText('Saved.')).toBeTruthy();
      expect(calls('PATCH', '/api/v1/drugs/')[0].body).toEqual({ minimumStockLevel: 25, isActive: false });
      expect(calls('GET', '/api/v1/drugs')).toHaveLength(0);
    });

    it('keeps the normal workspace when the read code is held too', async () => {
      route((url) => (url.pathname === '/api/v1/inventory' ? page([]) : undefined));
      renderWorkspace(PHARMACIST, '/portals/pharmacy/work/stock?tab=stock-adjust');
      expect(await screen.findByText('No medicines match.')).toBeTruthy();
      expect(screen.queryByLabelText('Medicine ID')).toBeNull();
    });
  });

  it('keeps doctors out of the Pharmacy portal (OD-PHA-008)', () => {
    renderWorkspace(['VIEW_FORMULARY', 'CREATE_PRESCRIPTION'], '/portals/pharmacy/work/stock?tab=formulary', 'DOCTOR');
    expect(screen.getByText(/not found/i)).toBeTruthy();
  });
});
