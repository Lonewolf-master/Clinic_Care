import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ACCESS_TOKEN_KEY } from './api';
import { ASSESSMENT_CODE, ClinicalPage, ICD10_CODE, type ClinicalMode, type ClinicalSection } from './ClinicalWorkspace';
import { PortalWorkspacePage } from './PortalPages';
import type { ApiOperationEntry } from './types';

const fetchMock = vi.fn<typeof fetch>();
const PATIENT_ID = '11111111-1111-4111-8111-111111111111';
const ENCOUNTER_ID = '22222222-2222-4222-8222-222222222222';
const DRUG_ID = '33333333-3333-4333-8333-333333333333';
const DIAGNOSIS_ID = '44444444-4444-4444-8444-444444444444';
// Default identity profiles (identity-service permissions/catalog.js).
const DOCTOR = ['get', 'search', 'VIEW_ENCOUNTER', 'CREATE_ENCOUNTER', 'WRITE_SOAP', 'RECORD_VITALS', 'MANAGE_DIAGNOSES',
  'SEARCH_ICD10', 'CREATE_PRESCRIPTION', 'CREATE_LAB_REQUEST', 'CREATE_REFERRAL', 'FINALISE_ENCOUNTER', 'VIEW_CATALOGUE', 'VIEW_FORMULARY'];
// An account whose formulary read was denied falls back to entering the drug ID.
const DOCTOR_NO_FORMULARY = DOCTOR.filter((code) => code !== 'VIEW_FORMULARY');
const NURSE = ['get', 'search', 'VIEW_ENCOUNTER', 'RECORD_VITALS', 'SEARCH_ICD10'];
// Admin holds UNLOCK_ENCOUNTER without VIEW_ENCOUNTER (OD-CLN-008): it unlocks by ID and never reads the record.
const ADMIN = ['get', 'search', 'UNLOCK_ENCOUNTER'];

const summary = {
  encounterId: ENCOUNTER_ID, patientId: PATIENT_ID, doctorId: '55555555-5555-4555-8555-555555555555', appointmentId: null,
  encounterType: 'OPD', status: 'OPEN', startedAt: '2026-12-12T09:00:00.000Z', finalizedAt: null,
};
const encounter = (overrides: Record<string, unknown> = {}) => ({
  ...summary,
  soap: { soapSubjective: 'Cough for 5 days', soapObjective: null, soapAssessment: null, soapPlan: null, updatedAt: null },
  vitalSigns: [], diagnoses: [], prescriptions: [], labRequests: [], referrals: [],
  ...overrides,
});
const ok = (data: unknown, status = 200) => new Response(JSON.stringify({ status: 'success', data, meta: {} }), { status });
const fail = (status: number, code: string, message: string, details?: unknown) =>
  new Response(JSON.stringify({ status: 'error', error: { code, message, ...(details ? { details } : {}) } }), { status });

function renderPage(mode: ClinicalMode, permissions = DOCTOR, section?: ClinicalSection) {
  return render(
    <MemoryRouter>
      <ClinicalPage language="en" mode={mode} section={section} permissions={permissions} backTo="/portals/doctor/work/consultation" />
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

/** Encounter list with one row, then the patient-name lookup, then the opened record. */
async function openRecord(record = encounter(), permissions = DOCTOR, section?: ClinicalSection) {
  fetchMock
    .mockResolvedValueOnce(ok({ items: [summary], page: 1, pageSize: 20, total: 1 }))
    .mockResolvedValueOnce(ok({ patientId: PATIENT_ID, firstName: 'Awa', lastName: 'Diallo' }))
    .mockResolvedValueOnce(ok(record));
  renderPage('encounters', permissions, section);
  expect(await screen.findByText('Awa Diallo')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Open' }));
  await screen.findByRole('tablist');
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

describe('clinical patterns', () => {
  it('accepts the ICD-10 codes clinical-service accepts', () => {
    expect(ICD10_CODE.test('J18.9')).toBe(true);
    expect(ICD10_CODE.test('A09')).toBe(true);
    expect(ICD10_CODE.test('J18.')).toBe(false);
    expect(ICD10_CODE.test('18.9')).toBe(false);
  });

  it('finds an ICD-10 code inside free assessment text', () => {
    expect(ASSESSMENT_CODE.test('Likely J18.9 community-acquired pneumonia')).toBe(true);
    expect(ASSESSMENT_CODE.test('Viral illness, review in 3 days')).toBe(false);
  });
});

describe('encounter list and opening', () => {
  it('lists encounters with patient names and opens the record on the SOAP notes', async () => {
    await openRecord();
    expect(call(0).url.pathname).toBe('/api/v1/encounters');
    expect(call(0).url.searchParams.get('pageSize')).toBe('20');
    expect(call(1).url.pathname).toBe(`/api/v1/PatientServices/${PATIENT_ID}`);
    expect(call(2).url.pathname).toBe(`/api/v1/encounters/${ENCOUNTER_ID}`);
    expect(screen.getByRole('tab', { name: 'Notes (SOAP)' }).getAttribute('aria-selected')).toBe('true');
    expect((screen.getByLabelText('Subjective') as HTMLTextAreaElement).value).toBe('Cough for 5 days');
  });

  it('filters by status from the first page', async () => {
    fetchMock.mockResolvedValue(ok({ items: [], page: 1, pageSize: 20, total: 0 }));
    renderPage('encounters', NURSE);
    await screen.findByText('No encounters match these filters.');
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'FINALIZED' } });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(call(1).url.searchParams.get('status')).toBe('FINALIZED');
    expect(screen.queryByRole('button', { name: 'Open a new encounter' })).toBeNull();
  });

  it('opens an encounter for the chosen patient and type, then shows the new record', async () => {
    fetchMock.mockResolvedValueOnce(ok(summary, 201)).mockResolvedValueOnce(ok(encounter()));
    renderPage('open');
    fireEvent.change(screen.getByLabelText('Or enter the patient ID'), { target: { value: PATIENT_ID } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this ID' }));
    fireEvent.change(screen.getByLabelText(/Encounter type/), { target: { value: 'EMERGENCY' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start encounter' }));
    await screen.findByRole('tablist');
    expect(call(0)).toMatchObject({ method: 'POST', body: { patientId: PATIENT_ID, encounterType: 'EMERGENCY', appointmentId: null } });
  });

  it('explains when the patient is not active', async () => {
    fetchMock.mockResolvedValueOnce(fail(422, 'ERR_BUSINESS_RULE', 'Business rule', { reason: 'PATIENT_NOT_ACTIVE' }));
    renderPage('open');
    fireEvent.change(screen.getByLabelText('Or enter the patient ID'), { target: { value: PATIENT_ID } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this ID' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start encounter' }));
    expect((await screen.findByRole('alert')).textContent).toContain('not active in the patient registry');
  });
});

describe('encounter record', () => {
  it('saves only the SOAP sections that changed, and clears a section with null', async () => {
    await openRecord();
    fetchMock.mockResolvedValueOnce(ok({ encounterId: ENCOUNTER_ID, status: 'OPEN' })).mockResolvedValueOnce(ok(encounter()));
    fireEvent.change(screen.getByLabelText('Subjective'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Assessment'), { target: { value: 'J18.9 Pneumonia' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save notes' }));
    await screen.findByText('Notes saved.');
    expect(call(3)).toMatchObject({ method: 'PUT', body: { soapSubjective: null, soapAssessment: 'J18.9 Pneumonia' } });
    expect(Object.keys(call(3).body)).toHaveLength(2);
  });

  it('checks vital signs before sending them', async () => {
    await openRecord(encounter(), NURSE, 'vitals');
    expect(screen.queryByRole('button', { name: 'Save notes' })).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Systolic BP/), { target: { value: '80' } });
    fireEvent.change(screen.getByLabelText(/^Diastolic BP/), { target: { value: '90' } });
    fireEvent.change(screen.getByLabelText(/^Temperature/), { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record vital signs' }));
    expect(screen.getByText('Systolic must be higher than diastolic.')).toBeTruthy();
    expect(screen.getByText('Enter a value from 25 to 45.')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(3);

    fetchMock.mockResolvedValueOnce(ok({ vitalSignsId: 'v1' }, 201)).mockResolvedValueOnce(ok(encounter()));
    fireEvent.change(screen.getByLabelText(/^Systolic BP/), { target: { value: '120' } });
    fireEvent.change(screen.getByLabelText(/^Diastolic BP/), { target: { value: '80' } });
    fireEvent.change(screen.getByLabelText(/^Temperature/), { target: { value: '38,2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record vital signs' }));
    await screen.findByText('Vital signs recorded.');
    expect(call(3)).toMatchObject({ method: 'POST', body: { bpSystolic: 120, bpDiastolic: 80, temperature: 38.2 } });
  });

  it('adds an ICD-10 diagnosis picked from the search and removes one only after confirmation', async () => {
    const withDiagnosis = encounter({
      diagnoses: [{ diagnosisId: DIAGNOSIS_ID, icd10Code: 'A09', icd10Description: 'Gastroenteritis', isPrimary: true, recordedAt: '2026-12-12T09:10:00.000Z' }],
    });
    await openRecord(withDiagnosis, DOCTOR, 'diagnoses');

    fetchMock.mockResolvedValueOnce(ok({ items: [{ code: 'J18.9', description: 'Pneumonia, unspecified' }] }));
    fireEvent.change(screen.getByLabelText('Search ICD-10 by code or title'), { target: { value: 'J18' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Use' }, { timeout: 2000 }));
    expect(call(3).url.searchParams.get('q')).toBe('J18');
    expect(screen.getByLabelText(/Make this the primary diagnosis/)).toHaveProperty('checked', false);

    fetchMock.mockResolvedValueOnce(ok({ diagnosisId: 'd2' }, 201)).mockResolvedValueOnce(ok(withDiagnosis));
    fireEvent.click(screen.getByRole('button', { name: 'Add diagnosis' }));
    await screen.findByText('Diagnosis added.');
    expect(call(4)).toMatchObject({ method: 'POST', body: { icd10Code: 'J18.9', icd10Description: 'Pneumonia, unspecified', isPrimary: false } });

    const row = screen.getByText('A09').closest('tr') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: 'Remove' }));
    expect(fetchMock).toHaveBeenCalledTimes(6);
    fetchMock.mockResolvedValueOnce(ok({ diagnosisId: DIAGNOSIS_ID, removed: true })).mockResolvedValueOnce(ok(encounter()));
    fireEvent.click(within(row).getByRole('button', { name: 'Confirm removal' }));
    await screen.findByText('Diagnosis removed.');
    expect(call(6)).toMatchObject({ method: 'DELETE' });
    expect(call(6).url.pathname).toBe(`/api/v1/encounters/${ENCOUNTER_ID}/diagnoses/${DIAGNOSIS_ID}`);
  });

  it('lets a doctor find a drug by name in the formulary and prescribe it', async () => {
    await openRecord(encounter(), DOCTOR, 'prescriptions');
    expect(screen.queryByText(/cannot browse the pharmacy formulary/)).toBeNull();
    fetchMock.mockResolvedValueOnce(ok({ items: [{ drugId: DRUG_ID, drugName: 'Amoxicillin', brandName: 'Amoxil', dosageForms: 'capsule', unit: '500 mg' }], pagination: { total: 1 } }));
    fireEvent.change(screen.getByLabelText('Find a drug in the formulary'), { target: { value: 'amox' } });
    // The search is debounced (300 ms); allow headroom when the whole suite runs in parallel.
    expect(await screen.findByText('Amoxil · capsule · 500 mg', {}, { timeout: 3000 })).toBeTruthy();
    expect(call(3).url.pathname).toBe('/api/v1/drugs');
    expect(call(3).url.searchParams.get('search')).toBe('amox');
    fireEvent.click(screen.getByRole('button', { name: 'Use' }));
    expect(screen.getByLabelText(/^Formulary drug ID/)).toHaveProperty('value', DRUG_ID);
    expect(screen.getByLabelText(/^Drug name/)).toHaveProperty('value', 'Amoxicillin');
  });

  it('asks for the formulary drug ID when the account cannot browse the formulary', async () => {
    await openRecord(encounter(), DOCTOR_NO_FORMULARY, 'prescriptions');
    expect(screen.getByText(/cannot browse the pharmacy formulary/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Create prescription' }));
    expect(screen.getByText('Enter a valid ID (UUID).')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(3);

    fetchMock.mockResolvedValueOnce(ok({ prescriptionId: 'p1' }, 201)).mockResolvedValueOnce(ok(encounter()));
    const values: Record<string, string> = {
      'Formulary drug ID': DRUG_ID, 'Drug name': 'Amoxicillin 500mg', Dosage: '1 capsule', Frequency: '3x daily', Duration: '7 days', Route: 'oral',
    };
    for (const [label, value] of Object.entries(values)) {
      fireEvent.change(screen.getByLabelText(new RegExp(`^${label}`)), { target: { value } });
    }
    fireEvent.click(screen.getByRole('button', { name: 'Create prescription' }));
    await screen.findByText('Prescription saved and queued for the pharmacy.');
    expect(screen.queryByText(/sent to the pharmacy|until the pharmacy/)).toBeNull();
    expect(call(3)).toMatchObject({
      method: 'POST',
      body: { items: [{ drugId: DRUG_ID, drugName: 'Amoxicillin 500mg', dosage: '1 capsule', frequency: '3x daily', duration: '7 days', route: 'oral', notes: null }] },
    });
  });

  it('finalises only after confirmation and explains a missing assessment code', async () => {
    await openRecord(encounter(), DOCTOR, 'status');
    expect(screen.getByText(/has no ICD-10 code yet/)).toBeTruthy();
    const finalise = screen.getByRole('button', { name: 'Finalise encounter' });
    expect(finalise).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByLabelText(/I have reviewed this encounter/));
    fetchMock.mockResolvedValueOnce(fail(422, 'ERR_BUSINESS_RULE', 'Business rule', { reason: 'ASSESSMENT_MISSING_DIAGNOSIS' }));
    fireEvent.click(finalise);
    expect((await screen.findByRole('alert')).textContent).toContain('must contain at least one ICD-10 code');
    expect(call(3)).toMatchObject({ method: 'POST', body: {} });
    expect(call(3).url.pathname).toBe(`/api/v1/encounters/${ENCOUNTER_ID}/finalise`);
  });

  it('shows a finalised encounter read-only to the doctor, without an unlock form', async () => {
    const finalised = encounter({ status: 'FINALIZED', finalizedAt: '2026-12-12T10:00:00.000Z', soap: { soapAssessment: 'J18.9' } });
    await openRecord(finalised, DOCTOR, 'soap');
    expect(screen.getByText('This encounter is finalised and read-only.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save notes' })).toBeNull();
    expect(screen.getByText('J18.9')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Finalise' }));
    expect(screen.getByText('This encounter is already finalised.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Unlock encounter' })).toBeNull();
  });
});

describe('admin unlock by encounter ID', () => {
  it('unlocks with an ID and a reason without ever loading the clinical record', async () => {
    renderPage('unlock', ADMIN);
    expect(screen.queryByText(/confidential clinical information/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Unlock encounter' }));
    expect(screen.getByText('Enter a valid ID (UUID).')).toBeTruthy();
    expect(screen.getByText('Required')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(ok({ encounterId: ENCOUNTER_ID, status: 'OPEN' }));
    fireEvent.change(screen.getByLabelText(/^Encounter ID/), { target: { value: ENCOUNTER_ID } });
    fireEvent.change(screen.getByLabelText(/^Reason for unlocking/), { target: { value: 'Wrong drug recorded' } });
    fireEvent.click(screen.getByRole('button', { name: 'Unlock encounter' }));
    await screen.findByText('Encounter unlocked.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(call(0)).toMatchObject({ method: 'POST', body: { unlockReason: 'Wrong drug recorded' } });
    expect(call(0).url.pathname).toBe(`/api/v1/encounters/${ENCOUNTER_ID}/unlock`);
  });

  it('shows the service message when the encounter is not finalised', async () => {
    fetchMock.mockResolvedValueOnce(fail(409, 'ERR_CONFLICT', 'The encounter is not finalized.'));
    renderPage('unlock', ADMIN);
    fireEvent.change(screen.getByLabelText(/^Encounter ID/), { target: { value: ENCOUNTER_ID } });
    fireEvent.change(screen.getByLabelText(/^Reason for unlocking/), { target: { value: 'Correction' } });
    fireEvent.click(screen.getByRole('button', { name: 'Unlock encounter' }));
    expect((await screen.findByRole('alert')).textContent).toContain('not finalized');
  });
});

describe('prescription status', () => {
  it('labels the status as the clinical record copy, not pharmacy dispensing', async () => {
    const withPrescription = encounter({
      prescriptions: [{
        prescriptionId: 'p1', prescribedAt: '2026-12-12T09:20:00.000Z', status: 'PENDING',
        items: [{ drugId: DRUG_ID, drugName: 'Amoxicillin 500mg', dosage: '1 capsule', frequency: '3x daily', duration: '7 days', route: 'oral' }],
      }],
    });
    await openRecord(withPrescription, DOCTOR, 'prescriptions');
    const order = screen.getByText('Amoxicillin 500mg').closest('article') as HTMLElement;
    expect(within(order).getByText('Clinical record status')).toBeTruthy();
    expect(within(order).getByText('Pending')).toBeTruthy();
    expect(screen.getByText(/Dispensing is tracked by the pharmacy and is not shown here/)).toBeTruthy();
  });
});

describe('encounter creation while the clinician moves on', () => {
  it('keeps the newer patient selection and offers the encounter that was created', async () => {
    let resolveCreate: (response: Response) => void = () => {};
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => { resolveCreate = resolve; }));
    renderPage('open');
    fireEvent.change(screen.getByLabelText('Or enter the patient ID'), { target: { value: PATIENT_ID } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this ID' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start encounter' }));
    fireEvent.click(screen.getByRole('button', { name: 'Change patient' }));

    resolveCreate(ok(summary, 201));
    expect(await screen.findByText(/An encounter was opened for/)).toBeTruthy();
    expect(screen.getByLabelText('Or enter the patient ID')).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockResolvedValueOnce(ok(encounter()));
    fireEvent.click(screen.getByRole('button', { name: 'Open that encounter' }));
    await screen.findByRole('tablist');
    expect(call(1).url.pathname).toBe(`/api/v1/encounters/${ENCOUNTER_ID}`);
  });

  it('does not let a late creation take over a newer form for the same patient', async () => {
    let resolveCreate: (response: Response) => void = () => {};
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => { resolveCreate = resolve; }));
    renderPage('open');
    fireEvent.change(screen.getByLabelText('Or enter the patient ID'), { target: { value: PATIENT_ID } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this ID' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start encounter' }));
    // Leave the pending form and start a new one for the same patient, with a different type.
    fireEvent.click(screen.getByRole('button', { name: 'Change patient' }));
    fireEvent.change(screen.getByLabelText('Or enter the patient ID'), { target: { value: PATIENT_ID } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this ID' }));
    fireEvent.change(screen.getByLabelText(/Encounter type/), { target: { value: 'FOLLOW_UP' } });

    resolveCreate(ok(summary, 201));
    expect(await screen.findByText(/An encounter was opened for/)).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByLabelText(/Encounter type/)).toHaveProperty('value', 'FOLLOW_UP');
    expect(screen.getByRole('button', { name: 'Start encounter' })).toHaveProperty('disabled', false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('clinical portal access', () => {
  const paths: Array<[ApiOperationEntry['method'], string]> = [
    ['post', '/api/v1/encounters'], ['get', '/api/v1/encounters'], ['get', '/api/v1/encounters/{id}'], ['get', '/api/v1/icd10/search'],
    ['put', '/api/v1/encounters/{id}/soap'], ['post', '/api/v1/encounters/{id}/vitals'], ['post', '/api/v1/encounters/{id}/diagnoses'],
    ['delete', '/api/v1/encounters/{id}/diagnoses/{diagnosisId}'], ['post', '/api/v1/encounters/{id}/prescriptions'],
    ['post', '/api/v1/encounters/{id}/lab-requests'], ['post', '/api/v1/encounters/{id}/referrals'],
    ['post', '/api/v1/encounters/{id}/finalise'], ['post', '/api/v1/encounters/{id}/unlock'],
  ];
  const operations: ApiOperationEntry[] = paths.map(([method, path]) => ({
    method, path, operation: { summary: 'Clinical', 'x-decision-status': 'proposed' }, module: 'M3 — Clinical / EMR',
  }));

  function renderWorkspace(permissions: string[], path = '/portals/doctor/work/consultation', ops = operations) {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/portals/:portalId/work/:areaId" element={<PortalWorkspacePage language="en" operations={ops} contractAvailable permissions={permissions} />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  const card = (title: string) => screen.getByRole('heading', { name: title }).closest('article') as HTMLElement;

  it('links every doctor action to the clinical workspace', () => {
    renderWorkspace(DOCTOR);
    for (const [title, tab] of [
      ['Encounter list', 'encounter-list'], ['Open an encounter', 'encounter-open'], ['Record SOAP notes', 'encounter-soap'],
      ['Prescribe', 'encounter-prescription'], ['Finalise the encounter', 'encounter-finalise'], ['Search ICD-10', 'icd10-search'],
    ]) {
      expect(card(title).querySelector('a.action-open')?.getAttribute('href')).toBe(`/portals/doctor/work/consultation?tab=${tab}`);
    }
    expect(screen.queryByRole('heading', { name: 'Unlock a finalised encounter' })).toBeNull();
  });

  it('gives the Admin profile the unlock action without encounter read access', async () => {
    renderWorkspace(ADMIN);
    expect(card('Unlock a finalised encounter').querySelector('a.action-open')?.getAttribute('href'))
      .toBe('/portals/doctor/work/consultation?tab=encounter-unlock');
    expect(screen.queryByRole('heading', { name: 'Encounter list' })).toBeNull();
    cleanup();
    renderWorkspace(ADMIN, '/portals/doctor/work/consultation?tab=encounter-unlock');
    expect(screen.getByRole('heading', { name: 'Unlock a finalised encounter', level: 1 })).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('still shows Coming soon when the gateway does not publish the clinical contract', () => {
    renderWorkspace(DOCTOR, '/portals/doctor/work/consultation', []);
    expect(card('Encounter list').querySelector('a.action-open')).toBeNull();
    expect(card('Encounter list').textContent).toContain('Coming soon');
  });

  it('opens the workspace from a link and refuses it without the permission', async () => {
    fetchMock.mockResolvedValue(ok({ items: [], page: 1, pageSize: 20, total: 0 }));
    renderWorkspace(DOCTOR, '/portals/doctor/work/consultation?tab=encounter-list');
    expect(await screen.findByRole('heading', { name: 'Encounters', level: 1 })).toBeTruthy();
    cleanup();
    renderWorkspace(NURSE, '/portals/doctor/work/consultation?tab=encounter-prescription');
    expect(screen.getByRole('heading', { name: 'Portal not found' })).toBeTruthy();
  });
});
