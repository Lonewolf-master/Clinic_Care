import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PortalWorkspacePage } from './PortalPages';
import { ACCESS_TOKEN_KEY } from './api';
import type { ApiOperationEntry, HttpMethod } from './types';

const PATIENT_ID = '00000000-0000-4000-8000-000000000001';
const fetchMock = vi.fn<typeof fetch>();

function operation(method: HttpMethod, path: string): ApiOperationEntry {
  return { method, path, module: 'test', operation: {} };
}

function renderWorkspace(path: string, permissions: string[], operations: ApiOperationEntry[]) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/portals/:portalId/work/:areaId"
          element={<PortalWorkspacePage language="en" operations={operations} contractAvailable permissions={permissions} />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  sessionStorage.clear();
  sessionStorage.setItem(ACCESS_TOKEN_KEY, 'staff-access-token');
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe('portal public-endpoint workflows', () => {
  it('shows Laboratory workflows as available when their operations are in the Gateway contract', () => {
    const operations = [
      operation('get', '/api/v1/lab-requests'),
      operation('get', '/api/v1/lab-requests/{id}'),
      operation('put', '/api/v1/lab-requests/{id}/status'),
      operation('get', '/api/v1/test-catalogue'),
      operation('get', '/api/v1/test-catalogue/{id}'),
    ];

    renderWorkspace(
      '/portals/laboratory/work/worklist',
      ['VIEW_LAB_REQUESTS', 'UPDATE_LAB_STATUS', 'VIEW_CATALOGUE'],
      operations,
    );

    expect(screen.getAllByText('Available')).toHaveLength(5);
    expect(screen.queryByText('Coming soon')).toBeNull();
  });

  it('gates appointment history and no-show actions by their dedicated permissions', () => {
    const operations = [
      operation('get', '/api/v1/appointments/{id}/history'),
      operation('put', '/api/v1/appointments/{id}/no-show'),
    ];

    renderWorkspace('/portals/nurse/work/appointments-queue', ['VIEW_APPOINTMENT_HISTORY'], operations);
    expect(screen.getByRole('heading', { name: 'Appointment history' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Record a no-show' })).toBeNull();

    cleanup();
    renderWorkspace('/portals/nurse/work/appointments-queue', ['MARK_NO_SHOW'], operations);
    expect(screen.getByRole('heading', { name: 'Record a no-show' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Appointment history' })).toBeNull();
  });

  it('keeps pharmacy writes hidden without management permissions while showing authorized reads', () => {
    const operations = [
      operation('get', '/api/v1/drugs/categories'),
      operation('patch', '/api/v1/drugs/{id}'),
      operation('post', '/api/v1/inventory/adjust'),
      operation('get', '/api/v1/inventory/{drugId}/movements'),
    ];

    renderWorkspace(
      '/portals/pharmacy/work/stock',
      ['VIEW_FORMULARY', 'VIEW_INVENTORY'],
      operations,
    );

    expect(screen.getByRole('heading', { name: 'Medicine categories' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Medicine movement history' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Update medicine' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Adjust stock' })).toBeNull();
  });

  it('shows manual offline-registration sync to authorized nurses and deactivation only to Admins', () => {
    const operations = [
      operation('post', '/api/v1/PatientServices/offline-registrations'),
      operation('patch', '/api/v1/PatientServices/{patientId}/deactivate'),
    ];

    renderWorkspace('/portals/nurse/work/patient-registration', ['offlineSync'], operations);
    expect(screen.getByRole('heading', { name: 'Synchronize offline registrations' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Deactivate a patient record' })).toBeNull();

    cleanup();
    renderWorkspace('/portals/admin/work/patient-administration', ['deactivate'], operations);
    expect(screen.getByRole('heading', { name: 'Deactivate a patient record' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Synchronize offline registrations' })).toBeNull();

    cleanup();
    renderWorkspace('/portals/admin/work/patient-administration', [], operations);
    expect(screen.queryByRole('heading', { name: 'Deactivate a patient record' })).toBeNull();
  });

  it('loads patient details only for a searchable account with individual-record permission', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      status: 'success',
      data: { patientId: PATIENT_ID, name: 'Mina Example', status: 'active' },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    const operations = [
      operation('get', '/api/v1/PatientServices'),
      operation('get', '/api/v1/PatientServices/{patientId}'),
    ];
    const detailUrl = `/portals/doctor/work/patient-context?tab=patient-detail&patientId=${PATIENT_ID}`;

    renderWorkspace(detailUrl, ['search', 'get'], operations);
    expect(await screen.findByText('Mina Example')).toBeTruthy();

    cleanup();
    renderWorkspace(detailUrl, ['search'], operations);
    expect(await screen.findByRole('heading', { name: 'Portal not found' })).toBeTruthy();
  });
});
