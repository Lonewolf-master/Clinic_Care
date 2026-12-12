import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ACCESS_TOKEN_KEY } from './api';
import { ActionWorkflowPage } from './ActionWorkflow';
import type { ApiOperationEntry, OpenApiDocument } from './types';
import type { PortalAction } from './portals';

const fetchMock = vi.fn<typeof fetch>();
const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
const originalAnchorClick = Object.getOwnPropertyDescriptor(HTMLAnchorElement.prototype, 'click');

const action: PortalAction = {
  id: 'result-report',
  title: { en: 'Result report', fr: 'Rapport de résultat' },
  description: { en: 'Download the authorized report.', fr: 'Télécharger le rapport autorisé.' },
  endpoint: { moduleId: 'laboratory', method: 'get', path: '/api/v1/lab-requests/{id}/report' },
};

const operation: ApiOperationEntry = {
  method: 'get',
  path: '/api/v1/lab-requests/{id}/report',
  module: 'laboratory',
  operation: {
    operationId: 'getLabReport',
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
  },
};

const document: OpenApiDocument = {
  openapi: '3.0.3',
  info: { title: 'ClinicCare API', version: '1' },
  paths: {},
};

function renderWorkflow() {
  return render(
    <MemoryRouter>
      <ActionWorkflowPage
        language="en"
        action={action}
        operation={operation}
        document={document}
        backTo="/portals/laboratory/work/results"
      />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  sessionStorage.clear();
  sessionStorage.setItem(ACCESS_TOKEN_KEY, 'lab-access-token');
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:lab-report') });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  Object.defineProperty(HTMLAnchorElement.prototype, 'click', { configurable: true, value: vi.fn() });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  if (originalCreateObjectURL) Object.defineProperty(URL, 'createObjectURL', originalCreateObjectURL);
  else Reflect.deleteProperty(URL, 'createObjectURL');
  if (originalRevokeObjectURL) Object.defineProperty(URL, 'revokeObjectURL', originalRevokeObjectURL);
  else Reflect.deleteProperty(URL, 'revokeObjectURL');
  if (originalAnchorClick) Object.defineProperty(HTMLAnchorElement.prototype, 'click', originalAnchorClick);
  else Reflect.deleteProperty(HTMLAnchorElement.prototype, 'click');
});

describe('contract-driven action workflow responses', () => {
  it('downloads a successful binary operation using the contract path parameter', async () => {
    fetchMock.mockResolvedValue(new Response('%PDF-data', {
      status: 200,
      headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="lab-result.pdf"' },
    }));

    renderWorkflow();
    fireEvent.change(screen.getByLabelText('id (path)'), { target: { value: 'request-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByText('lab-result.pdf')).toBeTruthy();
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/v1/lab-requests/request-1/report');
  });

  it('marks 401/403 responses as errors and keeps the server response visible', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      error: { message: 'Laboratory permission required.' },
    }), { status: 403, headers: { 'Content-Type': 'application/json' } }));

    renderWorkflow();
    fireEvent.change(screen.getByLabelText('id (path)'), { target: { value: 'request-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect((await screen.findByRole('alert')).textContent).toContain('HTTP 403');
    expect(screen.getByText(/Laboratory permission required/)).toBeTruthy();
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled();
  });

  it('submits the offline-registration batch JSON only after explicit confirmation', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ status: 'success', data: { results: {} } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));
    const syncAction: PortalAction = {
      id: 'offline-registration-sync',
      title: { en: 'Synchronize offline registrations', fr: 'Synchroniser les inscriptions hors ligne' },
      description: { en: 'Submit a manual JSON batch.', fr: 'Envoyer un lot JSON manuel.' },
      endpoint: { moduleId: 'patients', method: 'post', path: '/api/v1/PatientServices/offline-registrations' },
    };
    const syncOperation: ApiOperationEntry = {
      method: 'post',
      path: '/api/v1/PatientServices/offline-registrations',
      module: 'patients',
      operation: {
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['operations'], properties: { operations: { type: 'array' } } } } },
        },
      },
    };

    render(
      <MemoryRouter>
        <ActionWorkflowPage
          language="en"
          action={syncAction}
          operation={syncOperation}
          document={document}
          backTo="/portals/nurse/work/patient-registration"
        />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: '[{"provisionalPatientId":"p-1","idempotencyKey":"sync-1","createdAt":"2026-12-12T00:00:00.000Z","payload":{"name":"Example Patient"}}]' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm and submit' }));
    expect(await screen.findByText(/Request completed/)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, request] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/api/v1/PatientServices/offline-registrations');
    expect(request?.method).toBe('POST');
    expect(JSON.parse(String(request?.body))).toEqual({
      operations: [{
        provisionalPatientId: 'p-1',
        idempotencyKey: 'sync-1',
        createdAt: '2026-12-12T00:00:00.000Z',
        payload: { name: 'Example Patient' },
      }],
    });
  });

  it('submits Admin patient deactivation with the required path ID and reason', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ status: 'success', data: {} }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));
    const deactivateAction: PortalAction = {
      id: 'patient-deactivate',
      title: { en: 'Deactivate a patient record', fr: 'Désactiver un dossier patient' },
      description: { en: 'Admin-only correction.', fr: 'Correction réservée à l’Admin.' },
      endpoint: { moduleId: 'patients', method: 'patch', path: '/api/v1/PatientServices/{patientId}/deactivate' },
    };
    const deactivateOperation: ApiOperationEntry = {
      method: 'patch',
      path: '/api/v1/PatientServices/{patientId}/deactivate',
      module: 'patients',
      operation: {
        parameters: [{ name: 'patientId', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['reason'], properties: { reason: { type: 'string' } } } } },
        },
      },
    };

    render(
      <MemoryRouter>
        <ActionWorkflowPage
          language="en"
          action={deactivateAction}
          operation={deactivateOperation}
          document={document}
          backTo="/portals/admin/work/patient-administration"
        />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText('patientId (path)'), { target: { value: 'patient-123' } });
    fireEvent.change(screen.getByLabelText(/reason/), { target: { value: 'Duplicate obsolete record' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm and submit' }));
    expect(await screen.findByText(/Request completed/)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, request] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/api/v1/PatientServices/patient-123/deactivate');
    expect(request?.method).toBe('PATCH');
    expect(JSON.parse(String(request?.body))).toEqual({ reason: 'Duplicate obsolete record' });
  });
});
