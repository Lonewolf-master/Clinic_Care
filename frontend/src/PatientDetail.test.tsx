import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ACCESS_TOKEN_KEY } from './api';
import { PatientDetailPage } from './PatientDetail';

const PATIENT_ID = '00000000-0000-4000-8000-000000000001';
const fetchMock = vi.fn<typeof fetch>();
const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');

function renderPatientDetail({
  canDownloadPhoto = false,
  canUploadPhoto = false,
  canGenerateBarcode = false,
}: {
  canDownloadPhoto?: boolean;
  canUploadPhoto?: boolean;
  canGenerateBarcode?: boolean;
} = {}) {
  return render(
    <MemoryRouter>
      <PatientDetailPage
        language="en"
        patientId={PATIENT_ID}
        backTo="/portals/doctor/work/patient-context?tab=patient-search"
        canDownloadPhoto={canDownloadPhoto}
        canUploadPhoto={canUploadPhoto}
        canGenerateBarcode={canGenerateBarcode}
      />
    </MemoryRouter>,
  );
}

function patientResponse() {
  return new Response(JSON.stringify({
    status: 'success',
    data: { patientId: PATIENT_ID, name: 'Mina Example', dateOfBirth: '1990-01-02', phone: '+237000000000', status: 'active' },
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

function errorResponse(status: number, message: string) {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  sessionStorage.clear();
  sessionStorage.setItem(ACCESS_TOKEN_KEY, 'staff-access-token');
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:patient-photo') });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  if (originalCreateObjectURL) Object.defineProperty(URL, 'createObjectURL', originalCreateObjectURL);
  else Reflect.deleteProperty(URL, 'createObjectURL');
  if (originalRevokeObjectURL) Object.defineProperty(URL, 'revokeObjectURL', originalRevokeObjectURL);
  else Reflect.deleteProperty(URL, 'revokeObjectURL');
});

describe('patient detail workflow', () => {
  it('loads the authorized patient record and photo with bearer authentication', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname.endsWith('/photo')) {
        return new Response(new Blob(['jpeg-data'], { type: 'image/jpeg' }), {
          status: 200,
          headers: { 'Content-Type': 'image/jpeg' },
        });
      }
      return patientResponse();
    });

    renderPatientDetail({ canDownloadPhoto: true });

    expect(await screen.findByText('Mina Example')).toBeTruthy();
    expect(await screen.findByRole('img', { name: 'Patient photo' })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.headers).toMatchObject({ Authorization: 'Bearer staff-access-token' });
    }
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe(`/api/v1/PatientServices/${PATIENT_ID}`);
  });

  it('generates and displays a barcode only after the user requests it', async () => {
    fetchMock.mockResolvedValueOnce(patientResponse()).mockResolvedValueOnce(new Response(JSON.stringify({
      status: 'success',
      data: { patientId: PATIENT_ID, barcode: 'data:image/png;base64,abc', generatedAt: '2026-01-01T00:00:00Z' },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    renderPatientDetail({ canGenerateBarcode: true });
    await screen.findByText('Mina Example');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Generate barcode' }));

    expect(await screen.findByRole('img', { name: 'Patient barcode' })).toBeTruthy();
    expect(new URL(String(fetchMock.mock.calls[1][0]), 'http://localhost').pathname).toBe(`/api/v1/PatientServices/${PATIENT_ID}/barcode`);
  });

  it('uploads only a JPEG within the service size limit and surfaces success', async () => {
    fetchMock.mockResolvedValueOnce(patientResponse()).mockResolvedValueOnce(new Response(JSON.stringify({
      status: 'success',
      data: { patientId: PATIENT_ID, photoUrl: `/api/v1/patients/${PATIENT_ID}/photo` },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    renderPatientDetail({ canUploadPhoto: true });
    await screen.findByText('Mina Example');
    const file = new File(['jpeg-data'], 'patient.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('Choose JPEG photo'), { target: { files: [file] } });

    expect(await screen.findByText('Patient photo updated.')).toBeTruthy();
    const [url, init] = fetchMock.mock.calls[1];
    expect(new URL(String(url), 'http://localhost').pathname).toBe(`/api/v1/PatientServices/${PATIENT_ID}/photo`);
    expect(init?.method).toBe('PUT');
    expect(init?.headers).toMatchObject({
      Authorization: 'Bearer staff-access-token',
      'Content-Type': 'application/octet-stream',
    });
    expect(init?.body).toBe(file);
  });

  it('surfaces forbidden detail errors instead of showing an empty record', async () => {
    fetchMock.mockResolvedValueOnce(errorResponse(403, 'Patient access denied.'));

    renderPatientDetail();

    expect((await screen.findByRole('alert')).textContent).toBe('Patient access denied.');
    expect(screen.queryByText('No photo is on file.')).toBeNull();
  });

  it('rejects invalid photo files without sending an upload request', async () => {
    fetchMock.mockResolvedValueOnce(patientResponse());

    renderPatientDetail({ canUploadPhoto: true });
    await screen.findByText('Mina Example');
    fireEvent.change(screen.getByLabelText('Choose JPEG photo'), {
      target: { files: [new File(['png-data'], 'patient.png', { type: 'image/png' })] },
    });

    expect((await screen.findByRole('alert')).textContent).toContain('Choose a JPEG image.');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });
});
