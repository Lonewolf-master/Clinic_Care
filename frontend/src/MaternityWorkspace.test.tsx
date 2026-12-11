import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ACCESS_TOKEN_KEY } from './api';
import { contentKey, gestationalWeeks, MaternityPage, type MaternityMode } from './MaternityWorkspace';
import { PortalWorkspacePage } from './PortalPages';
import type { ApiOperationEntry } from './types';

const fetchMock = vi.fn<typeof fetch>();
const PATIENT_ID = '11111111-1111-4111-8111-111111111111';
const PREGNANCY_ID = '22222222-2222-4222-8222-222222222222';
const EPISODE_ID = '33333333-3333-4333-8333-333333333333';
const NURSE = ['search', 'register', 'VIEW_PREGNANCY', 'ENROL_PREGNANCY', 'RECORD_ANC_VISIT', 'RECORD_LABOUR'];
const RECEPTION = ['register', 'get', 'search', 'BOOK_APPOINTMENT', 'VIEW_CALENDAR', 'CHECK_IN', 'VIEW_QUEUE', 'ADD_WALK_IN'];

const pregnancy = {
  pregnancyId: PREGNANCY_ID, patientId: PATIENT_ID, enrollmentDate: '2026-11-01', lmpDate: '2026-08-01',
  eddDate: '2027-05-08', eddProvenance: 'LMP_PLUS_280', gravidity: 2, parity: 1, status: 'ACTIVE',
};
const ok = (data: unknown, status = 200, meta: Record<string, unknown> = {}) =>
  new Response(JSON.stringify({ status: 'success', data, meta }), { status });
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
  return {
    url: new URL(String(input), window.location.origin),
    init: init ?? {},
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
    key: (init?.headers as Record<string, string> | undefined)?.['Idempotency-Key'],
  };
}

function enrolDraft() {
  fireEvent.change(screen.getByLabelText(/Last menstrual period/), { target: { value: '2026-08-01' } });
  fireEvent.change(screen.getByLabelText(/Gravidity/), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText(/Parity/), { target: { value: '1' } });
}

async function openVisitForm(visits: unknown[] = []) {
  fetchMock.mockResolvedValueOnce(ok([pregnancy])).mockResolvedValueOnce(ok(visits));
  renderPage('visit');
  choosePatientById();
  fireEvent.click(await screen.findByRole('button', { name: 'Choose' }));
  await waitFor(() => expect(screen.getByLabelText(/Visit number/)).toHaveProperty('value', String(visits.length + 1)));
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

describe('maternity helpers', () => {
  it('counts gestational weeks between calendar dates, whatever the time of day', () => {
    expect(gestationalWeeks('2026-08-01', '2026-10-24T00:30')).toBe(12);
    expect(gestationalWeeks('2026-08-01', '2026-10-23T23:59')).toBe(11);
    expect(gestationalWeeks('2026-03-01', '2026-03-29T01:00')).toBe(4);
    expect(gestationalWeeks('2026-08-01', '2026-07-01T10:00')).toBe('');
  });

  it('derives the idempotency key from the submitted content', () => {
    const body = { patientId: PATIENT_ID, lmpDate: '2026-08-01' };
    expect(contentKey('enrol', body)).toBe(contentKey('enrol', { ...body }));
    expect(contentKey('enrol', body)).not.toBe(contentKey('enrol', { ...body, lmpDate: '2026-08-02' }));
    expect(contentKey('enrol', body)).not.toBe(contentKey('visit', body));
    expect(contentKey('enrol', body)).toMatch(/^[\x21-\x7e]{1,128}$/);
  });
});

describe('maternity workspace', () => {
  it('enrols a pregnancy through the gateway with the staff token and an idempotency key', async () => {
    fetchMock.mockResolvedValueOnce(ok(pregnancy, 201));
    renderPage('enrol');
    choosePatientById();
    enrolDraft();
    fireEvent.click(screen.getByRole('button', { name: 'Enrol pregnancy' }));

    expect(await screen.findByText('Pregnancy enrolled.')).toBeTruthy();
    const { url, init, body, key } = call(0);
    expect(url.pathname).toBe('/api/v1/maternity/pregnancies');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer staff-access-token' });
    expect(body).toEqual({ patientId: PATIENT_ID, lmpDate: '2026-08-01', gravidity: 2, parity: 1, calculateEdd: true });
    expect(key).toBe(contentKey('enrol', body));
  });

  it('reuses the same key when the same enrolment is retried from a fresh screen', async () => {
    fetchMock.mockResolvedValueOnce(fail(503, 'ERR_SERVICE_UNAVAILABLE', 'Patient Service is unavailable.'));
    renderPage('enrol');
    choosePatientById();
    enrolDraft();
    fireEvent.click(screen.getByRole('button', { name: 'Enrol pregnancy' }));
    expect(await screen.findByText(/could not be reached\. Nothing was saved/)).toBeTruthy();
    cleanup();

    fetchMock.mockResolvedValueOnce(ok(pregnancy, 200));
    renderPage('enrol');
    choosePatientById();
    enrolDraft();
    fireEvent.click(screen.getByRole('button', { name: 'Enrol pregnancy' }));
    expect(await screen.findByText('Pregnancy enrolled.')).toBeTruthy();
    expect(call(1).key).toBe(call(0).key);
  });

  it('shows the eligibility refusal from maternity-service', async () => {
    fetchMock.mockResolvedValueOnce(fail(422, 'ERR_PATIENT_INELIGIBLE', 'Patient does not meet the maternity eligibility requirement.'));
    renderPage('enrol');
    choosePatientById();
    enrolDraft();
    fireEvent.click(screen.getByRole('button', { name: 'Enrol pregnancy' }));
    expect(await screen.findByText('This patient does not meet the maternity eligibility requirement.')).toBeTruthy();
  });

  it('pages through patient matches and keeps results tied to the submitted search', async () => {
    const patients = (page: number) => ok(
      [{ patientId: `0000000${page}-0000-4000-8000-000000000000`, firstName: page === 1 ? 'Amina' : 'Brenda', lastName: 'Example', status: 'ACTIVE' }],
      200, { page, pageSize: 10, total: 11 },
    );
    fetchMock.mockResolvedValueOnce(patients(1)).mockResolvedValueOnce(patients(2));
    renderPage('records');
    fireEvent.change(screen.getByRole('textbox', { name: 'Find the patient' }), { target: { value: 'Example' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('Amina Example')).toBeTruthy();
    expect(screen.getByText('11 record(s) for “Example”')).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'Find the patient' }), { target: { value: 'something else' } });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Brenda Example')).toBeTruthy();
    expect(call(1).url.searchParams.get('q')).toBe('Example');
    expect(call(1).url.searchParams.get('page')).toBe('2');
    expect(screen.getByText('Page 2 of 2')).toBeTruthy();
  });

  it('asks for confirmation and a reason when a visit is earlier than the schedule, then resubmits', async () => {
    await openVisitForm();
    fetchMock
      .mockResolvedValueOnce(fail(409, 'ERR_EARLY_VISIT_CONFIRMATION_REQUIRED', 'Confirm the early visit.', {
        warning: { visitNumber: 1, milestoneGestationalAgeWeeks: 16, submittedGestationalAgeWeeks: 12 },
      }))
      .mockResolvedValueOnce(ok({ visitId: 'v1' }, 201))
      .mockResolvedValueOnce(ok([{ visitId: 'v1', visitNumber: 1, visitDate: '2026-10-24T08:00:00.000Z', gestationalAgeWeeks: 12, riskFlag: false }]));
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
    // the next visit number comes from the list reloaded after the save
    await waitFor(() => expect(screen.getByLabelText(/Visit number/)).toHaveProperty('value', '2'));
  });

  it('withdraws an early-visit confirmation when the warned visit is edited', async () => {
    await openVisitForm();
    fetchMock.mockResolvedValueOnce(fail(409, 'ERR_EARLY_VISIT_CONFIRMATION_REQUIRED', 'Confirm.', {
      warning: { visitNumber: 1, milestoneGestationalAgeWeeks: 16, submittedGestationalAgeWeeks: 12 },
    }));
    fireEvent.change(screen.getByLabelText(/Gestational age/), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save visit' }));
    fireEvent.click(await screen.findByLabelText('I confirm this early visit'));
    fireEvent.change(screen.getByLabelText(/Reason for the early visit/), { target: { value: 'Reason' } });

    fireEvent.change(screen.getByLabelText(/Gestational age/), { target: { value: '13' } });
    expect(screen.queryByLabelText('I confirm this early visit')).toBeNull();
    fetchMock.mockResolvedValueOnce(ok({ visitId: 'v1' }, 201)).mockResolvedValueOnce(ok([]));
    fireEvent.click(screen.getByRole('button', { name: 'Save visit' }));
    await screen.findByText('Antenatal visit recorded.');
    expect(call(3).body.confirmEarlyVisit).toBeUndefined();
    expect(call(3).body.overrideReason).toBeUndefined();
  });

  it('locks the visit form while a save is in flight so no edit is lost', async () => {
    await openVisitForm();
    let resolve: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(new Promise((done) => { resolve = done; }));
    fireEvent.click(screen.getByRole('button', { name: 'Save visit' }));
    expect(screen.getByLabelText('Blood pressure').matches(':disabled')).toBe(true);
    fetchMock.mockResolvedValueOnce(ok([]));
    await act(async () => resolve(ok({ visitId: 'v1' }, 201)));
    expect(await screen.findByText('Antenatal visit recorded.')).toBeTruthy();
    expect(screen.getByLabelText('Blood pressure').matches(':disabled')).toBe(false);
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

  it('resumes a labour episode that is already open instead of opening a second one', async () => {
    fetchMock
      .mockResolvedValueOnce(ok([pregnancy]))
      .mockResolvedValueOnce(fail(409, 'ERR_LABOUR_EPISODE_OPEN', 'Already open.', { labourEpisodeId: EPISODE_ID, startedAt: '2026-12-01T05:00:00.000Z', location: null }))
      .mockResolvedValueOnce(ok({ observationId: 'o1' }, 201));
    renderPage('labour');
    choosePatientById();
    fireEvent.click(await screen.findByRole('button', { name: 'Choose' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open a labour episode' }));
    expect(await screen.findByText(/already open for this pregnancy; it has been resumed/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Cervical dilation'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save observation' }));
    await screen.findByText('Partograph observation recorded.');
    expect(call(2).url.pathname).toBe(`/api/v1/maternity/labour-episodes/${EPISODE_ID}/observations`);
    expect(call(2).body.observations).toEqual({ cervicalDilation: 4 });
  });

  it('switches off only the step maternity-service refuses', async () => {
    fetchMock
      .mockResolvedValueOnce(ok([pregnancy]))
      .mockResolvedValueOnce(ok({ labourEpisodeId: EPISODE_ID, startedAt: '2026-12-01T05:00:00.000Z' }, 201))
      .mockResolvedValueOnce(fail(503, 'ERR_DECISION_REQUIRED', 'Disabled.'));
    renderPage('labour');
    choosePatientById();
    fireEvent.click(await screen.findByRole('button', { name: 'Choose' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open a labour episode' }));
    await screen.findByRole('button', { name: 'Save observation' });
    fireEvent.click(screen.getByRole('button', { name: 'Record delivery' }));
    expect(await screen.findByText(/Delivery capture is switched off/)).toBeTruthy();
    expect(call(2).body.labourEpisodeId).toBe(EPISODE_ID);
    expect(screen.getByRole('button', { name: 'Save observation' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Record delivery' })).toBeNull();
  });

  it('explains that labour capture is switched off when maternity-service refuses the episode', async () => {
    fetchMock
      .mockResolvedValueOnce(ok([pregnancy]))
      .mockResolvedValueOnce(fail(503, 'ERR_DECISION_REQUIRED', 'Disabled.'));
    renderPage('labour');
    choosePatientById();
    fireEvent.click(await screen.findByRole('button', { name: 'Choose' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open a labour episode' }));
    expect(await screen.findByText(/Labour episode and partograph capture are switched off/)).toBeTruthy();
    expect(call(1).body).toMatchObject({ pregnancyId: PREGNANCY_ID });
    expect(screen.queryByRole('button', { name: 'Open a labour episode' })).toBeNull();
  });
});

describe('maternity portal access', () => {
  // Decision statuses as published by the maternity contract.
  const operations: ApiOperationEntry[] = [
    ['get', '/api/v1/maternity/pregnancies', 'approved read capability'],
    ['post', '/api/v1/maternity/pregnancies', 'implemented with OD-MAT-02 default'],
    ['post', '/api/v1/maternity/pregnancies/{pregnancyId}/visits', 'implemented; clinical ranges/vocabularies OD-MAT-01'],
    ['post', '/api/v1/maternity/labour-episodes', 'disabled unless PARTOGRAPH_ENABLED and approved template configured; OD-MAT-06'],
  ].map(([method, path, status]) => ({
    method: method as ApiOperationEntry['method'], path, operation: { summary: 'Maternity', 'x-decision-status': status }, module: 'M10 — Maternity & ANC',
  }));

  function renderWorkspace(permissions: string[], path = '/portals/nurse/work/triage-maternity') {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/portals/:portalId/work/:areaId" element={<PortalWorkspacePage language="en" operations={operations} contractAvailable permissions={permissions} />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  const card = (title: string) => screen.getByRole('heading', { name: title }).closest('article') as HTMLElement;

  it('opens records, enrolment and ANC visits for a nurse, and flags labour as needing confirmation', () => {
    renderWorkspace(NURSE);
    for (const title of ['Pregnancy records', 'Enrol a pregnancy', 'Record an ANC visit']) {
      expect(card(title).querySelector('a.action-open')).not.toBeNull();
    }
    expect(card('Labour & delivery').querySelector('a.action-open')).not.toBeNull();
    expect(card('Labour & delivery').textContent).toContain('Needs confirmation');
  });

  it('offers the same maternity workflows in the doctor portal', () => {
    renderWorkspace(NURSE, '/portals/doctor/work/maternity');
    expect(card('Enrol a pregnancy').querySelector('a.action-open')).not.toBeNull();
  });

  it('hides them from a Reception account, which maps to the Nurse role without maternity codes', () => {
    renderWorkspace(RECEPTION);
    expect(screen.queryByRole('heading', { name: 'Pregnancy records' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Enrol a pregnancy' })).toBeNull();
  });

  it('does not offer visit recording to an account that cannot read pregnancies', () => {
    renderWorkspace(['RECORD_ANC_VISIT', 'ENROL_PREGNANCY']);
    expect(screen.queryByRole('heading', { name: 'Record an ANC visit' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Enrol a pregnancy' })).toBeTruthy();
  });

  it('refuses a direct link to a maternity screen without the permission', () => {
    renderWorkspace(RECEPTION, '/portals/nurse/work/triage-maternity?tab=maternity-enrol');
    expect(screen.getByRole('heading', { name: 'Portal not found' })).toBeTruthy();
  });
});
