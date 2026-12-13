import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ACCESS_TOKEN_KEY } from './api';
import { LaboratoryPage, TEST_CODE, validateTestDraft, type LabStatus, type LaboratoryMode } from './LaboratoryWorkspace';
import { PortalWorkspacePage } from './PortalPages';
import type { ApiOperationEntry } from './types';

const fetchMock = vi.fn<typeof fetch>();
const PATIENT_ID = '11111111-1111-4111-8111-111111111111';
const REQUEST_ID = '22222222-2222-4222-8222-222222222222';
const TEST_ID = '33333333-3333-4333-8333-333333333333';
// Default identity profiles (identity-service permissions/catalog.js).
const LAB = ['get', 'search', 'VIEW_LAB_REQUESTS', 'UPDATE_LAB_STATUS', 'ENTER_RESULT', 'VALIDATE_RESULT', 'PRINT_REPORT', 'VIEW_CATALOGUE'];
// The Admin profile keeps the catalogue (FR-LAB-06) and no lab-request access.
const ADMIN = ['get', 'search', 'VIEW_CATALOGUE', 'MANAGE_CATALOGUE'];
const DOCTOR = ['get', 'search', 'VIEW_LAB_REQUESTS', 'VIEW_CATALOGUE'];

const summary = (overrides: Record<string, unknown> = {}) => ({
  labRequestId: REQUEST_ID, encounterId: '44444444-4444-4444-8444-444444444444', patientId: PATIENT_ID, testId: TEST_ID,
  testName: 'Haemoglobin', testCode: 'HB', urgency: 'STAT', status: 'REQUESTED', requestedAt: '2026-12-12T08:00:00.000Z',
  specimenReceivedAt: null, ...overrides,
});
const ENTERED_AT = '2026-12-13T09:40:00.123Z';
const REVISION = 2;
const request = (overrides: Record<string, unknown> = {}) => ({
  ...summary(), referenceRange: { low: 11.5, high: 16.5, unit: 'g/dL' }, specimenType: 'Blood',
  clinicalNotes: 'Pale, tired', resultValue: null, resultFileUrl: null, resultNotes: null, resultFlag: null, resultRevision: 0, ...overrides,
});
const test = (overrides: Record<string, unknown> = {}) => ({
  testId: TEST_ID, testCode: 'HB', testName: 'Haemoglobin', specimenType: 'Blood', turnaroundTimeMinutes: 60,
  referenceRangeLow: 11.5, referenceRangeHigh: 16.5, referenceRangeUnit: 'g/dL', isActive: true, ...overrides,
});
const ok = (data: unknown, status = 200) => new Response(JSON.stringify({ status: 'success', data, meta: {} }), { status });
const fail = (status: number, code: string, message: string, details?: unknown) =>
  new Response(JSON.stringify({ status: 'error', error: { code, message, ...(details ? { details } : {}) } }), { status });
const page = (items: unknown[]) => ok({ items, pagination: { page: 1, pageSize: 20, total: items.length } });

function renderPage(mode: LaboratoryMode, permissions = LAB, status?: LabStatus) {
  return render(
    <MemoryRouter>
      <LaboratoryPage language="en" mode={mode} status={status} permissions={permissions} backTo="/portals/laboratory/work/worklist" />
    </MemoryRouter>,
  );
}

function call(index: number) {
  const [input, init] = fetchMock.mock.calls[index];
  return {
    url: new URL(String(input), window.location.origin),
    method: init?.method ?? 'GET',
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
  };
}

const patient = { patientId: PATIENT_ID, firstName: 'Awa', lastName: 'Diallo', dateOfBirth: '1990-04-02', gender: 'FEMALE', medicalRecordNumber: 'MRN-00042' };

/** Worklist with one row and its patient-name lookup, then the opened request: patient identity (call 2) and record (call 3). */
async function openRequest(record = request(), permissions = LAB, identity: Response = ok(patient)) {
  fetchMock
    .mockResolvedValueOnce(page([summary({ status: record.status })]))
    .mockResolvedValueOnce(ok({ patientId: PATIENT_ID, firstName: 'Awa', lastName: 'Diallo' }))
    .mockResolvedValueOnce(identity)
    .mockResolvedValueOnce(ok(record));
  renderPage('worklist', permissions);
  expect(await screen.findByText('Awa Diallo')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Open' }));
  await screen.findByText('Pale, tired');
}

beforeEach(() => {
  sessionStorage.clear();
  sessionStorage.setItem(ACCESS_TOKEN_KEY, 'staff-access-token');
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('catalogue rules', () => {
  const text = { required: 'Required', badCode: 'code', wholePositive: 'whole', number: 'number', unitNeeded: 'unit', lowBelowHigh: 'order' };
  const draft = (overrides: Record<string, string> = {}) => ({
    testCode: 'HB', testName: 'Haemoglobin', specimenType: 'Blood', turnaroundTimeMinutes: '60',
    referenceRangeLow: '11.5', referenceRangeHigh: '16,5', referenceRangeUnit: 'g/dL', ...overrides,
  });
  // validateTestDraft only reads the messages it needs.
  const check = (overrides: Record<string, string> = {}) => validateTestDraft(draft(overrides), text as never);

  it('accepts the test codes laboratory-service accepts', () => {
    expect(TEST_CODE.test('HB_A1c-2')).toBe(true);
    expect(TEST_CODE.test('HB A1C')).toBe(false);
    expect(TEST_CODE.test('X'.repeat(21))).toBe(false);
  });

  it('mirrors TestCreate: unit with a bound, low below high, whole-number turnaround', () => {
    expect(check().errors).toEqual({});
    expect(check().body).toMatchObject({ referenceRangeHigh: 16.5, turnaroundTimeMinutes: 60 });
    expect(check({ referenceRangeUnit: '' }).errors.referenceRangeUnit).toBe('unit');
    expect(check({ referenceRangeLow: '17' }).errors.referenceRangeHigh).toBe('order');
    expect(check({ turnaroundTimeMinutes: '1.5' }).errors.turnaroundTimeMinutes).toBe('whole');
    expect(check({ referenceRangeLow: '', referenceRangeHigh: '', referenceRangeUnit: '' }).errors).toEqual({});
  });
});

describe('worklist', () => {
  it('lists requests with patient names and filters by status', async () => {
    fetchMock
      .mockResolvedValueOnce(page([summary()]))
      .mockResolvedValueOnce(ok({ patientId: PATIENT_ID, firstName: 'Awa', lastName: 'Diallo' }))
      .mockResolvedValueOnce(page([]));
    renderPage('worklist');
    expect(await screen.findByText('Awa Diallo')).toBeTruthy();
    expect(call(0).url.pathname).toBe('/api/v1/lab-requests');
    expect(call(0).url.searchParams.has('status')).toBe(false);
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'IN_PROGRESS' } });
    expect(await screen.findByText('No lab request matches these filters.')).toBeTruthy();
    expect(call(2).url.searchParams.get('status')).toBe('IN_PROGRESS');
  });

  it('starts on the status the portal action names', async () => {
    fetchMock.mockResolvedValueOnce(page([]));
    renderPage('worklist', LAB, 'RESULT_PENDING_VALIDATION');
    await screen.findByText('No lab request matches these filters.');
    expect(call(0).url.searchParams.get('status')).toBe('RESULT_PENDING_VALIDATION');
  });
});

describe('request lifecycle', () => {
  it('records specimen receipt without sending a receipt time', async () => {
    await openRequest();
    fetchMock
      .mockResolvedValueOnce(ok(request({ status: 'SPECIMEN_RECEIVED' })))
      .mockResolvedValueOnce(ok(request({ status: 'SPECIMEN_RECEIVED' })));
    fireEvent.change(screen.getByLabelText(/^Specimen type/), { target: { value: 'Capillary blood' } });
    fireEvent.click(screen.getByLabelText(/I have checked the specimen label/));
    fireEvent.click(screen.getByRole('button', { name: 'Record specimen receipt' }));
    expect(await screen.findByText('Specimen receipt recorded.')).toBeTruthy();
    expect(call(4)).toMatchObject({
      method: 'PUT', body: { status: 'SPECIMEN_RECEIVED', specimenType: 'Capillary blood' },
    });
    expect(call(4).url.pathname).toBe(`/api/v1/lab-requests/${REQUEST_ID}/status`);
    expect(await screen.findByRole('button', { name: 'Start processing' })).toBeTruthy();
  });

  it('shows the patient identity and needs the label check before receipt', async () => {
    await openRequest();
    expect(call(2).url.pathname).toBe(`/api/v1/PatientServices/${PATIENT_ID}`);
    const panel = screen.getByRole('region', { name: 'Patient identity' });
    expect(panel.textContent).toMatch(/Awa Diallo/);
    expect(panel.textContent).toMatch(/2 Apr 1990/);
    expect(panel.textContent).toMatch(/MRN-00042/);
    expect(panel.textContent).toMatch(/FEMALE/);
    fireEvent.click(screen.getByRole('button', { name: 'Record specimen receipt' }));
    expect(await screen.findByText('Confirm the patient identity check first.')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('warns when the patient details cannot be loaded and still shows the patient ID', async () => {
    await openRequest(request(), LAB, fail(503, 'ERR_UNAVAILABLE', 'down'));
    const panel = screen.getByRole('region', { name: 'Patient identity' });
    expect(panel.textContent).toMatch(/Patient details could not be loaded/);
    expect(panel.textContent).toContain(PATIENT_ID);
    // The attestation names the fallback check actually possible, not name and date of birth.
    expect(screen.queryByLabelText(/name and date of birth/)).toBeNull();
    expect(screen.getByLabelText(/against the patient ID and the request form/)).toBeTruthy();
  });

  it('does not allow receipt while the patient identity is still loading', async () => {
    fetchMock
      .mockResolvedValueOnce(page([summary()]))
      .mockResolvedValueOnce(ok({ patientId: PATIENT_ID, firstName: 'Awa', lastName: 'Diallo' }))
      .mockReturnValueOnce(new Promise<Response>(() => {}))
      .mockResolvedValueOnce(ok(request()));
    renderPage('worklist');
    fireEvent.click(await screen.findByRole('button', { name: 'Open' }));
    await screen.findByText('Pale, tired');
    expect(screen.getByRole('button', { name: 'Record specimen receipt' })).toHaveProperty('disabled', true);
    expect(screen.getByLabelText(/I have checked the specimen label/)).toHaveProperty('disabled', true);
    expect(screen.getByText('Wait for the patient identity to load before recording receipt.')).toBeTruthy();
  });

  it('rejects a collection time in the future', async () => {
    await openRequest();
    fireEvent.change(screen.getByLabelText('Collected at (optional)'), { target: { value: '2999-01-01T10:00' } });
    fireEvent.click(screen.getByLabelText(/I have checked the specimen label/));
    fireEvent.click(screen.getByRole('button', { name: 'Record specimen receipt' }));
    expect(await screen.findByText('The collection time cannot be in the future.')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('asks for confirmation of an out-of-range result before saving it (SRS-ERR-06)', async () => {
    await openRequest(request({ status: 'IN_PROGRESS' }));
    fetchMock.mockResolvedValueOnce(ok({
      saved: false, warning: 'RESULT_OUT_OF_RANGE', resultFlag: 'CRITICAL_HIGH', refRangeLow: 11.5, refRangeHigh: 16.5, refRangeUnit: 'g/dL',
    }));
    fireEvent.change(screen.getByLabelText(/Result value/), { target: { value: '21 g/dL' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save result' }));
    expect(await screen.findByText('This result is outside the reference range')).toBeTruthy();
    expect(screen.getByText(/Nothing was saved yet/)).toBeTruthy();
    expect(call(4).body).toEqual({ resultValue: '21 g/dL', expectedResultRevision: 0 });
    const save = screen.getByRole('button', { name: 'Save the confirmed result' });
    expect(save).toHaveProperty('disabled', true);

    fireEvent.click(screen.getByLabelText('I have checked this value and confirm it'));
    fetchMock
      .mockResolvedValueOnce(ok({ saved: true, ...request({ status: 'RESULT_PENDING_VALIDATION', resultValue: '21 g/dL', resultFlag: 'CRITICAL_HIGH' }) }))
      .mockResolvedValueOnce(ok(request({ status: 'RESULT_PENDING_VALIDATION', resultValue: '21 g/dL', resultFlag: 'CRITICAL_HIGH' })));
    fireEvent.click(save);
    expect(await screen.findByText('Result saved. It now awaits validation.')).toBeTruthy();
    expect(call(5).body).toEqual({ resultValue: '21 g/dL', outOfRangeAcknowledged: true, expectedResultRevision: 0 });
    expect(await screen.findByText('Critically high')).toBeTruthy();
  });

  it('withdraws the confirmation when the value is edited', async () => {
    await openRequest(request({ status: 'IN_PROGRESS' }));
    fetchMock.mockResolvedValueOnce(ok({ saved: false, warning: 'RESULT_OUT_OF_RANGE', resultFlag: 'CRITICAL_LOW', refRangeLow: 11.5, refRangeHigh: 16.5, refRangeUnit: 'g/dL' }));
    fireEvent.change(screen.getByLabelText(/Result value/), { target: { value: '4 g/dL' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save result' }));
    fireEvent.click(await screen.findByLabelText('I have checked this value and confirm it'));
    fireEvent.change(screen.getByLabelText(/Result value/), { target: { value: '14 g/dL' } });
    expect(screen.queryByText('This result is outside the reference range')).toBeNull();
    expect(screen.getByRole('button', { name: 'Save result' })).toHaveProperty('disabled', false);
  });

  it('needs a value or a file link, and only http(s) links', async () => {
    await openRequest(request({ status: 'IN_PROGRESS' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save result' }));
    expect(await screen.findByText('Enter a result value or a result file link.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Result file link/), { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save result' }));
    expect(await screen.findByText('Enter an http or https link.')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('validates only after the final-release confirmation', async () => {
    await openRequest(request({ status: 'RESULT_PENDING_VALIDATION', resultValue: '13.5 g/dL', resultFlag: 'NORMAL', resultEnteredAt: ENTERED_AT, resultRevision: REVISION }));
    const validate = screen.getByRole('button', { name: 'Validate and release' });
    expect(validate).toHaveProperty('disabled', true);
    // Correction stays folded away behind its own button until it is needed.
    expect(screen.queryByLabelText(/Result value/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Correct the result' }));
    expect(screen.getByLabelText(/Result value/)).toHaveProperty('value', '13.5 g/dL');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByLabelText(/Result value/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Interpreting notes'), { target: { value: 'Reviewed.' } });
    fireEvent.click(screen.getByLabelText('I have reviewed this result and want to release it'));
    fetchMock
      .mockResolvedValueOnce(ok(request({ status: 'AVAILABLE', resultValue: '13.5 g/dL' })))
      .mockResolvedValueOnce(ok(request({ status: 'AVAILABLE', resultValue: '13.5 g/dL', validationNotes: 'Reviewed.' })));
    fireEvent.click(validate);
    expect(await screen.findByText('Result validated and released to the doctor.')).toBeTruthy();
    expect(call(4)).toMatchObject({ method: 'PUT', body: { validationNotes: 'Reviewed.', expectedResultRevision: REVISION } });
    expect(call(4).url.pathname).toBe(`/api/v1/lab-requests/${REQUEST_ID}/validate`);
    expect(await screen.findByRole('button', { name: 'Open report' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel request' })).toBeNull();
  });

  it('reloads and asks for a fresh review when the result changed before release', async () => {
    await openRequest(request({ status: 'RESULT_PENDING_VALIDATION', resultValue: '13.5 g/dL', resultEnteredAt: ENTERED_AT, resultRevision: REVISION }));
    fireEvent.click(screen.getByLabelText('I have reviewed this result and want to release it'));
    const newer = '2026-12-13T09:45:00.000Z';
    fetchMock
      .mockResolvedValueOnce(fail(409, 'ERR_CONFLICT', 'changed', { reason: 'RESULT_CHANGED' }))
      .mockResolvedValueOnce(ok(request({ status: 'RESULT_PENDING_VALIDATION', resultValue: '14.1 g/dL', resultEnteredAt: newer, resultRevision: REVISION + 1 })));
    fireEvent.click(screen.getByRole('button', { name: 'Validate and release' }));
    expect(await screen.findByText(/changed by someone else since you opened it/)).toBeTruthy();
    expect(await screen.findByText('14.1 g/dL')).toBeTruthy();
    // The confirmation is withdrawn: the new value must be reviewed before it can be released.
    expect(screen.getByLabelText('I have reviewed this result and want to release it')).toHaveProperty('checked', false);
    expect(screen.getByRole('button', { name: 'Validate and release' })).toHaveProperty('disabled', true);
    expect(screen.queryByText('Result validated and released to the doctor.')).toBeNull();
  });

  it('sends the displayed revision with a correction and reloads on conflict', async () => {
    await openRequest(request({ status: 'RESULT_PENDING_VALIDATION', resultValue: '13.5 g/dL', resultFileUrl: 'https://files.example/r1.pdf', resultEnteredAt: ENTERED_AT, resultRevision: REVISION }));
    fireEvent.click(screen.getByRole('button', { name: 'Correct the result' }));
    fireEvent.change(screen.getByLabelText(/Lab notes/), { target: { value: 'Notes only' } });
    fetchMock
      .mockResolvedValueOnce(fail(409, 'ERR_CONFLICT', 'changed', { reason: 'RESULT_CHANGED' }))
      .mockResolvedValueOnce(ok(request({ status: 'RESULT_PENDING_VALIDATION', resultValue: '13.5 g/dL', resultFileUrl: 'https://files.example/r2.pdf', resultEnteredAt: '2026-12-13T09:45:00.000Z', resultRevision: REVISION + 1 })));
    fireEvent.click(screen.getByRole('button', { name: 'Save result' }));
    expect(await screen.findByText(/changed by someone else since you opened it/)).toBeTruthy();
    expect(call(4).body).toMatchObject({ resultNotes: 'Notes only', expectedResultRevision: REVISION });
    expect(await screen.findByText('https://files.example/r2.pdf')).toBeTruthy();
    expect(screen.queryByLabelText(/Result value/)).toBeNull();
  });

  it('shows the report in a frame that cannot run scripts', async () => {
    await openRequest(request({ status: 'AVAILABLE', resultValue: '13.5 g/dL' }));
    fetchMock.mockResolvedValueOnce(new Response('<h1>Report</h1>', { status: 200, headers: { 'Content-Type': 'text/html' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Open report' }));
    const frame = await screen.findByTitle('Lab result report');
    expect(frame.getAttribute('srcdoc')).toBe('<h1>Report</h1>');
    expect(frame.getAttribute('sandbox')).not.toContain('allow-scripts');
    expect(call(4).url.pathname).toBe(`/api/v1/lab-requests/${REQUEST_ID}/report`);
  });

  it('cancels with a required reason', async () => {
    await openRequest();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel request' }));
    expect(await screen.findByText('Required')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(4);
    fetchMock
      .mockResolvedValueOnce(ok(request({ status: 'CANCELLED' })))
      .mockResolvedValueOnce(ok(request({ status: 'CANCELLED', cancellationReason: 'Duplicate order' })));
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: 'Duplicate order' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel request' }));
    // Cancellation is terminal: nothing is sent until it is confirmed, and "Keep the request" backs out.
    expect(screen.getByText('Cancel this lab request?')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(4);
    fireEvent.click(screen.getByRole('button', { name: 'Keep the request' }));
    expect(screen.queryByText('Cancel this lab request?')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel request' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm cancellation' }));
    expect(await screen.findByText('Lab request cancelled.')).toBeTruthy();
    expect(call(4).body).toEqual({ status: 'CANCELLED', cancellationReason: 'Duplicate order' });
    expect(await screen.findByText(/Duplicate order/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Record specimen receipt' })).toBeNull();
  });

  it('explains a step the state machine refuses', async () => {
    await openRequest();
    fireEvent.click(screen.getByLabelText(/I have checked the specimen label/));
    fetchMock.mockResolvedValueOnce(fail(422, 'ERR_BUSINESS_RULE', 'A lab request that is CANCELLED cannot become SPECIMEN_RECEIVED', { rule: 'SM-LAB-01' }));
    fireEvent.click(screen.getByRole('button', { name: 'Record specimen receipt' }));
    expect(await screen.findByText(/This step is not allowed for the request’s current status/)).toBeTruthy();
  });

  it('shows no lab steps to a doctor reading a released result', async () => {
    await openRequest(request({ status: 'AVAILABLE', resultValue: '13.5 g/dL' }), DOCTOR);
    expect(screen.getByText('13.5 g/dL')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open report' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel request' })).toBeNull();
  });
});

describe('test catalogue', () => {
  it('lets the Admin add a test, sending only filled fields', async () => {
    fetchMock.mockResolvedValueOnce(page([test()]));
    renderPage('catalogue', ADMIN);
    expect(await screen.findByText('Haemoglobin')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add a test' }));
    fireEvent.change(screen.getByLabelText(/^Code/), { target: { value: 'GLU' } });
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Glucose' } });
    fireEvent.change(screen.getByLabelText(/^Specimen type/), { target: { value: 'Blood' } });
    fetchMock.mockResolvedValueOnce(ok(test({ testCode: 'GLU' }), 201)).mockResolvedValueOnce(page([test()]));
    fireEvent.click(screen.getByRole('button', { name: 'Save test' }));
    expect(await screen.findByText('Test saved.')).toBeTruthy();
    expect(call(1)).toMatchObject({ method: 'POST', body: { testCode: 'GLU', testName: 'Glucose', specimenType: 'Blood' } });
    expect(Object.keys(call(1).body)).toHaveLength(3);
  });

  it('withdraws a test only after confirmation', async () => {
    fetchMock.mockResolvedValueOnce(page([test()]));
    renderPage('catalogue', ADMIN);
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw' }));
    fetchMock.mockResolvedValueOnce(ok(test({ isActive: false }))).mockResolvedValueOnce(page([]));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm withdrawal' }));
    expect(await screen.findByText('Test withdrawn. It can no longer be ordered.')).toBeTruthy();
    expect(call(1)).toMatchObject({ method: 'PUT' });
    expect(call(1).url.pathname).toBe(`/api/v1/test-catalogue/${TEST_ID}/deactivate`);
  });

  it('is read-only for laboratory staff', async () => {
    fetchMock.mockResolvedValueOnce(page([test()]));
    renderPage('catalogue', LAB);
    expect(await screen.findByText('Haemoglobin')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a test' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Withdraw' })).toBeNull();
  });
});

describe('laboratory portal access', () => {
  const paths: Array<[ApiOperationEntry['method'], string]> = [
    ['get', '/api/v1/lab-requests'], ['get', '/api/v1/lab-requests/{id}'], ['put', '/api/v1/lab-requests/{id}/status'],
    ['put', '/api/v1/lab-requests/{id}/result'], ['put', '/api/v1/lab-requests/{id}/validate'], ['get', '/api/v1/lab-requests/{id}/report'],
    ['get', '/api/v1/test-catalogue'], ['get', '/api/v1/test-catalogue/{id}'], ['put', '/api/v1/test-catalogue/{id}/deactivate'],
  ];
  const operations: ApiOperationEntry[] = paths.map(([method, path]) => ({
    method, path, operation: { summary: 'Laboratory', 'x-decision-status': 'proposed' }, module: 'M4 — Laboratory',
  }));

  function renderWorkspace(permissions: string[], path: string, ops = operations) {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/portals/:portalId/work/:areaId" element={<PortalWorkspacePage language="en" operations={ops} contractAvailable permissions={permissions} activeRole="LABORATORY" />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  const card = (title: string) => screen.getByRole('heading', { name: title }).closest('article') as HTMLElement;

  it('links laboratory actions to the workspace', () => {
    renderWorkspace(LAB, '/portals/laboratory/work/results');
    for (const [title, tab] of [['Enter a result', 'result-entry'], ['Validate & release', 'result-validation'], ['Result report', 'result-report']]) {
      expect(card(title).querySelector('a.action-open')?.getAttribute('href')).toBe(`/portals/laboratory/work/results?tab=${tab}`);
    }
  });

  it('opens Validate & release on the requests awaiting validation', async () => {
    fetchMock.mockResolvedValueOnce(page([]));
    renderWorkspace(LAB, '/portals/laboratory/work/results?tab=result-validation');
    expect(screen.getByRole('heading', { name: 'Laboratory worklist', level: 1 })).toBeTruthy();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(call(0).url.searchParams.get('status')).toBe('RESULT_PENDING_VALIDATION');
  });

  it('gives the Admin the catalogue but not the request worklist', () => {
    renderWorkspace(ADMIN, '/portals/laboratory/work/worklist?tab=lab-worklist');
    expect(screen.queryByRole('heading', { name: 'Laboratory worklist', level: 1 })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    cleanup();
    fetchMock.mockResolvedValueOnce(page([]));
    renderWorkspace(ADMIN, '/portals/laboratory/work/worklist?tab=test-catalogue');
    expect(screen.getByRole('heading', { name: 'Test catalogue', level: 1 })).toBeTruthy();
  });

  it('pauses result entry and release when the service does not report a result revision (older version)', async () => {
    // As an older laboratory-service returns it: no resultRevision field.
    const { resultRevision: _omitted, ...pending } = request({ status: 'RESULT_PENDING_VALIDATION', resultValue: '13.5 g/dL', resultFlag: 'NORMAL', resultEnteredAt: ENTERED_AT });
    void _omitted;
    await openRequest(pending as ReturnType<typeof request>);
    expect(await screen.findByRole('heading', { name: 'Result entry is paused' })).toBeTruthy();
    expect(screen.getByText('13.5 g/dL')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Validate and release' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Correct the result' })).toBeNull();
    expect(fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === 'PUT')).toBe(false);
  });

  it('sends a typed generic-form address for a lab action to the laboratory workspace', async () => {
    fetchMock.mockResolvedValueOnce(page([]));
    renderWorkspace(LAB, '/portals/laboratory/work/results?tab=workflow&action=result-validation');
    expect(await screen.findByRole('heading', { name: 'Laboratory worklist', level: 1 })).toBeTruthy();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(call(0).url.searchParams.get('status')).toBe('RESULT_PENDING_VALIDATION');
  });

  it('still shows Coming soon when the gateway does not publish the laboratory contract', () => {
    renderWorkspace(LAB, '/portals/laboratory/work/worklist', []);
    expect(card('Laboratory worklist').textContent).toMatch(/Coming soon/);
    expect(card('Laboratory worklist').querySelector('a.action-open')).toBeNull();
  });
});
