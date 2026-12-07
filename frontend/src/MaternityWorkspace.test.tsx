import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ACCESS_TOKEN_KEY } from './api';
import { MaternityPage, type MaternityMode } from './MaternityWorkspace';
import { PortalWorkspacePage } from './PortalPages';
import type { ApiOperationEntry } from './types';

const fetchMock = vi.fn<typeof fetch>();
const PATIENT_ID = '11111111-1111-4111-8111-111111111111';
const PREGNANCY_ID = '22222222-2222-4222-8222-222222222222';
const NURSE = ['search', 'register', 'VIEW_PREGNANCY', 'ENROL_PREGNANCY', 'RECORD_ANC_VISIT', 'RECORD_LABOUR'];
const RECEPTION = ['register', 'get', 'search', 'BOOK_APPOINTMENT', 'VIEW_CALENDAR', 'CHECK_IN', 'VIEW_QUEUE', 'ADD_WALK_IN'];

const pregnancy = {
  pregnancyId: PREGNANCY_ID, patientId: PATIENT_ID, enrollmentDate: '2026-11-01', lmpDate: '2026-08-01',
  eddDate: '2027-05-08', eddProvenance: 'LMP_PLUS_280', gravidity: 2, parity: 1, status: 'ACTIVE',
};
const ok = (data: unknown, status = 200) => new Response(JSON.stringify({ status: 'success', data, meta: {} }), { status });
const fail = (status: number, code: string, message: string, details?: unknown) =>
  new Response(JSON.stringify({ status: 'error', error: { code, message, fields: [], ...(details ? { details } : {}) } }), { status });

function renderPage(mode: MaternityMode, permissions = NURSE) {
  return render(
    <MemoryRouter>
      <MaternityPage language="en" mode={mode} permissions={permissions} backTo="/portals/nurse/work/triage-maternity" />
    </MemoryRouter>,
  );
}

function choosePatientById() {
  fireEvent.change(screen.getByLabelText('Or enter the patient ID'), { target: { value: PATIENT_ID } });
  fireEvent.click(screen.getByRole('button', { name: 'Use this ID' }));
}

function call(index: number) {
  const [input, init] = fetchMock.mock.calls[index];
  return { url: new URL(String(input), window.location.origin), init: init ?? {}, body: init?.body ? JSON.parse(String(init.body)) : undefined };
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

describe('maternity workspace', () => {
  it('enrols a pregnancy through the gateway with the staff token and an idempotency key', async () => {
    fetchMock.mockResolvedValueOnce(ok(pregnancy, 201));
    renderPage('enrol');
    choosePatientById();
    fireEvent.change(screen.getByLabelText(/Last menstrual period/), { target: { value: '2026-08-01' } });
    fireEvent.change(screen.getByLabelText(/Gravidity/), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(/Parity/), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enrol pregnancy' }));

    expect(await screen.findByText('Pregnancy enrolled.')).toBeTruthy();
    const { url, init, body } = call(0);
    expect(url.pathname).toBe('/api/v1/maternity/pregnancies');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer staff-access-token' });
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toMatch(/\S+/);
    expect(body).toEqual({ patientId: PATIENT_ID, lmpDate: '2026-08-01', gravidity: 2, parity: 1, calculateEdd: true });
  });

  it('shows the eligibility refusal from maternity-service', async () => {
    fetchMock.mockResolvedValueOnce(fail(422, 'ERR_PATIENT_INELIGIBLE', 'Patient does not meet the maternity eligibility requirement.'));
    renderPage('enrol');
    choosePatientById();
    fireEvent.change(screen.getByLabelText(/Last menstrual period/), { target: { value: '2026-08-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enrol pregnancy' }));
    expect(await screen.findByText('This patient does not meet the maternity eligibility requirement.')).toBeTruthy();
  });

  it('asks for confirmation and a reason when a visit is earlier than the schedule, then resubmits', async () => {
    fetchMock
      .mockResolvedValueOnce(ok([pregnancy]))
      .mockResolvedValueOnce(ok([]))
      .mockResolvedValueOnce(fail(409, 'ERR_EARLY_VISIT_CONFIRMATION_REQUIRED', 'Confirm the early visit.', {
        warning: { visitNumber: 1, milestoneGestationalAgeWeeks: 16, submittedGestationalAgeWeeks: 12 },
      }))
      .mockResolvedValueOnce(ok({ visitId: 'v1' }, 201))
      .mockResolvedValueOnce(ok([]));
    renderPage('visit');
    choosePatientById();
    fireEvent.click(await screen.findByRole('button', { name: 'Choose' }));
    await waitFor(() => expect(screen.getByLabelText(/Visit number/)).toHaveProperty('value', '1'));
    fireEvent.change(screen.getByLabelText(/Gestational age/), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText('Weight (kg)'), { target: { value: '61.5' } });
    fireEvent.change(screen.getByLabelText('Blood pressure'), { target: { value: '110/70' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save visit' }));

    expect(await screen.findByText(/Visit 1 is scheduled from 16 weeks/)).toBeTruthy();
    const first = call(2).body;
    expect(first).toMatchObject({ visitNumber: 1, gestationalAgeWeeks: 12, riskFlag: false, observations: { weightKg: 61.5, bloodPressure: '110/70' } });
    expect(first.confirmEarlyVisit).toBeUndefined();

    fireEvent.click(screen.getByLabelText('I confirm this early visit'));
    fireEvent.change(screen.getByLabelText(/Reason for the early visit/), { target: { value: 'Bleeding reported' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save visit' }));
    expect(await screen.findByText('Antenatal visit recorded.')).toBeTruthy();
    expect(call(3).body).toMatchObject({ confirmEarlyVisit: true, overrideReason: 'Bleeding reported' });
    expect(call(3).url.pathname).toBe(`/api/v1/maternity/pregnancies/${PREGNANCY_ID}/visits`);
  });

  it('shows only the actions the signed permissions allow', async () => {
    fetchMock
      .mockResolvedValueOnce(ok([pregnancy]))
      .mockResolvedValueOnce(ok([]))
      .mockResolvedValueOnce(ok({ ...pregnancy, latestRisk: null, schedule: null }));
    renderPage('records', ['VIEW_PREGNANCY']);
    choosePatientById();
    expect(await screen.findByText('2 / 1')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Enrol a new pregnancy' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(await screen.findByText('Pregnancy record')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Record an ANC visit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Labour & delivery' })).toBeNull();
  });

  it('explains that labour capture is switched off when maternity-service refuses it', async () => {
    fetchMock
      .mockResolvedValueOnce(ok([pregnancy]))
      .mockResolvedValueOnce(fail(503, 'ERR_DECISION_REQUIRED', 'This capability is disabled pending an approved clinical decision.'));
    renderPage('labour');
    choosePatientById();
    fireEvent.click(await screen.findByRole('button', { name: 'Choose' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open a labour episode' }));
    expect(await screen.findByText(/switched off until the clinic approves/)).toBeTruthy();
    expect(call(1).body).toMatchObject({ pregnancyId: PREGNANCY_ID });
    expect(screen.getByRole('button', { name: 'Open a labour episode' })).toHaveProperty('disabled', true);
  });
});

describe('maternity portal access', () => {
  const operations: ApiOperationEntry[] = [
    ['get', '/api/v1/maternity/pregnancies'],
    ['post', '/api/v1/maternity/pregnancies'],
    ['post', '/api/v1/maternity/pregnancies/{pregnancyId}/visits'],
    ['post', '/api/v1/maternity/labour-episodes'],
  ].map(([method, path]) => ({ method: method as ApiOperationEntry['method'], path, operation: { summary: 'Approved' }, module: 'M10 — Maternity & ANC' }));

  function renderWorkspace(permissions: string[], path = '/portals/nurse/work/triage-maternity') {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/portals/:portalId/work/:areaId" element={<PortalWorkspacePage language="en" operations={operations} contractAvailable permissions={permissions} />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('lists the maternity workflows for a nurse', () => {
    renderWorkspace(NURSE);
    for (const title of ['Pregnancy records', 'Enrol a pregnancy', 'Record an ANC visit', 'Labour & delivery']) {
      expect(screen.getByRole('heading', { name: title })).toBeTruthy();
    }
  });

  it('hides them from a Reception account, which maps to the Nurse role without maternity codes', () => {
    renderWorkspace(RECEPTION);
    expect(screen.queryByRole('heading', { name: 'Pregnancy records' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Enrol a pregnancy' })).toBeNull();
  });

  it('refuses a direct link to a maternity screen without the permission', () => {
    renderWorkspace(RECEPTION, '/portals/nurse/work/triage-maternity?tab=maternity-enrol');
    expect(screen.getByRole('heading', { name: 'Portal not found' })).toBeTruthy();
  });
});
