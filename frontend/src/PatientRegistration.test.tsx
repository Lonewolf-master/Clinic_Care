import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ACCESS_TOKEN_KEY } from './api';
import { PatientRegistrationPage } from './PatientRegistration';

const fetchMock = vi.fn<typeof fetch>();

function renderRegistration() {
  return render(
    <MemoryRouter>
      <PatientRegistrationPage language="en" backTo="/portals/nurse/work/patient-registration" />
    </MemoryRouter>,
  );
}

function fillRequiredFields() {
  fireEvent.change(screen.getByRole('textbox', { name: /First name/ }), {
    target: { value: 'Amina' },
  });
  fireEvent.change(screen.getByRole('textbox', { name: /Last name/ }), {
    target: { value: 'Example' },
  });
  fireEvent.change(screen.getByLabelText(/Date of birth/), {
    target: { value: '1990-04-12' },
  });
  fireEvent.change(screen.getByLabelText(/Sex/), { target: { value: 'FEMALE' } });
  fireEvent.change(screen.getByRole('textbox', { name: /Primary phone number/ }), {
    target: { value: '+237 671 234 567' },
  });
  fireEvent.change(screen.getByRole('textbox', { name: /Next-of-kin name/ }), {
    target: { value: 'Nora Example' },
  });
  fireEvent.change(screen.getByRole('textbox', { name: /Next-of-kin phone number/ }), {
    target: { value: '+237 671 234 568' },
  });
  fireEvent.change(screen.getByRole('textbox', { name: /Village.*neighbourhood/i }), {
    target: { value: 'Bamenda' },
  });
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
  vi.clearAllMocks();
});

describe('patient registration', () => {
  it('submits the implementation request body with the staff bearer token', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      status: 'success',
      data: {
        patientId: '00000000-0000-4000-8000-000000000001',
        clinicId: 'CC-2026-000001-1',
        firstName: 'Amina',
        lastName: 'Example',
      },
      meta: {},
    }), { status: 201, headers: { 'Content-Type': 'application/json' } }));

    renderRegistration();
    fillRequiredFields();
    fireEvent.click(screen.getByRole('button', { name: 'Check and register' }));

    expect(await screen.findByText('Patient record registered.')).toBeTruthy();
    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/api/v1/PatientServices');
    expect(options?.method).toBe('POST');
    expect(options?.headers).toMatchObject({
      Accept: 'application/json',
      'Accept-Language': 'en',
      'Content-Type': 'application/json',
      Authorization: 'Bearer staff-access-token',
    });
    expect(JSON.parse(String(options?.body))).toEqual({
      firstName: 'Amina',
      lastName: 'Example',
      dateOfBirth: '1990-04-12',
      sex: 'FEMALE',
      phoneNumber: '+237 671 234 567',
      nextOfKinName: 'Nora Example',
      nextOfKinPhone: '+237 671 234 568',
      villageNeighbourhood: 'Bamenda',
    });
    expect(screen.getByText('CC-2026-000001-1')).toBeTruthy();
  });

  it('offers only selecting an existing candidate when the API reports a possible duplicate', async () => {
    fetchMock.mockImplementation(async (_input, options) => {
      if (options?.body && JSON.parse(String(options.body)).duplicateResolution) {
        return new Response(JSON.stringify({
          status: 'success',
          data: {
            patientId: '00000000-0000-4000-8000-000000000009',
            clinicId: 'CC-2026-000009-9',
            firstName: 'Amina',
            lastName: 'Example',
          },
          meta: {},
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({
        status: 'error',
        error: {
          code: 'ERR_DUPLICATE_CANDIDATES',
          message: 'Possible matching records exist.',
          details: {
            candidates: [{
              patientId: '00000000-0000-4000-8000-000000000009',
              clinicId: 'CC-2026-000009-9',
              firstName: 'Amina',
              lastName: 'Example',
              dateOfBirth: '1990-04-12',
              phoneNumber: '671234567',
              status: 'ACTIVE',
              matchReasons: ['NAME_DOB', 'PHONE'],
            }],
          },
        },
      }), { status: 409, headers: { 'Content-Type': 'application/json' } });
    });

    renderRegistration();
    fillRequiredFields();
    fireEvent.click(screen.getByRole('button', { name: 'Check and register' }));

    const candidate = await screen.findByRole('radio', { name: /CC-2026-000009-9.*Amina Example/ });
    fireEvent.click(candidate);
    expect(screen.queryByRole('button', { name: /proceed as new/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Use selected record' }));

    expect(await screen.findByText('Existing patient selected. No new patient record was created.')).toBeTruthy();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(secondBody.duplicateResolution).toEqual({
      decision: 'USE_EXISTING',
      existingPatientId: '00000000-0000-4000-8000-000000000009',
    });
  });

  it('shows field-level validation details returned by the service', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      status: 'error',
      error: {
        code: 'ERR_VALIDATION',
        message: 'Please check the highlighted fields.',
        fields: [{ field: 'phoneNumber', code: 'INVALID_FORMAT', message: 'Enter a valid phone number.' }],
      },
    }), { status: 400, headers: { 'Content-Type': 'application/json' } }));

    renderRegistration();
    fillRequiredFields();
    fireEvent.click(screen.getByRole('button', { name: 'Check and register' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Please check the highlighted fields.',
    );
    expect(screen.getByText('Enter a valid phone number.')).toBeTruthy();
  });
});
