import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import { ACCESS_TOKEN_KEY } from './api';
import { STAFF_PORTALS } from './portals';

const signedInUser = {
  userId: '00000000-0000-4000-8000-000000000001',
  username: 'nurse_amina',
  fullName: 'Amina Example',
  role: 'NURSE',
  roles: ['NURSE'],
  profiles: ['NURSE', 'RECEPTION', 'LABORATORY'],
  permissions: [
    'BOOK_APPOINTMENT', 'VIEW_CALENDAR', 'CANCEL_APPOINTMENT', 'MODIFY_APPOINTMENT',
    'CHECK_IN', 'VIEW_QUEUE', 'ADD_WALK_IN', 'register', 'get', 'search',
    'VIEW_LAB_REQUESTS', 'VIEW_CATALOGUE', 'ENTER_RESULT', 'VALIDATE_RESULT', 'PRINT_REPORT',
  ],
  deniedPermissions: [],
  isActive: true,
  activatedAt: new Date().toISOString(),
  activationStatus: 'ACTIVE',
};

const contract = {
  openapi: '3.0.3',
  info: { title: 'ClinicCare API Gateway', version: '1.0.0' },
  paths: {
    '/api/v1/PatientServices': {
      get: {
        tags: ['M1 — Patient Management'],
        summary: 'Search for patients',
      },
      post: {
        tags: ['M1 — Patient Management'],
        summary: 'Register a new patient',
      },
    },
    '/api/v1/appointments': {
      get: {
        tags: ['M2 — Appointment & Queue'],
        summary: 'List appointments',
      },
      post: {
        tags: ['M2 — Appointment & Queue'],
        summary: 'Book an appointment',
      },
    },
    '/api/v1/appointments/{id}/cancel': {
      put: {
        tags: ['M2 — Appointment & Queue'],
        summary: 'Cancel an appointment',
        'x-decision-status': 'proposed',
      },
    },
  },
};

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  sessionStorage.clear();
  sessionStorage.setItem(ACCESS_TOKEN_KEY, 'test-access-token');
  fetchMock.mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith('/api/v1/auth/me')) {
      return new Response(JSON.stringify({ status: 'success', data: { user: signedInUser } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/docs/all.json')) {
      return new Response(JSON.stringify(contract), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ status: 'OK' }), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('ClinicCare staff portals', () => {
  it('opens role-based portal workflows and reports live actions', async () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: 'Care works better, together.' }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('link', { name: /nurse/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Welcome to Nursing & reception' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('link', { name: /appointments & queue/i }));
    expect(await screen.findByRole('heading', { name: 'Appointments & queue' })).toBeTruthy();
    expect(screen.getByText('Book an appointment')).toBeTruthy();
    expect(screen.getAllByText('Available').length).toBeGreaterThan(0);
    expect(screen.getByText('Cancel an appointment')).toBeTruthy();
    expect(screen.getAllByText('Needs confirmation').length).toBeGreaterThan(0);
    expect(screen.getByText(/contract marks this operation as proposed/i)).toBeTruthy();
  });

  it('opens the patient search tab from the nurse registration workflow', async () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Care works better, together.' })).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: /nurse/i }));
    expect(await screen.findByRole('heading', { name: 'Welcome to Nursing & reception' })).toBeTruthy();

    fireEvent.click(screen.getByRole('link', { name: /Patient registration/ }));
    expect(await screen.findByRole('heading', { name: 'Patient registration' })).toBeTruthy();
    fireEvent.click(screen.getAllByRole('link', { name: /open workflow/i })[0]);

    expect(await screen.findByRole('heading', { name: 'Search patient records' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Search' })).toBeTruthy();
  });

  it('opens the patient registration tab from the nurse registration workflow', async () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Care works better, together.' })).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: /nurse/i }));
    expect(await screen.findByRole('heading', { name: 'Welcome to Nursing & reception' })).toBeTruthy();

    fireEvent.click(screen.getByRole('link', { name: /Patient registration/ }));
    expect(await screen.findByRole('heading', { name: 'Patient registration' })).toBeTruthy();
    fireEvent.click(screen.getAllByRole('link', { name: /open workflow/i })[1]);

    expect(await screen.findByRole('heading', { name: 'Register a patient' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: /First name/ })).toBeTruthy();
  });

  it('keeps portal guidance available when the Gateway contract cannot load', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/auth/me')) {
        return new Response(JSON.stringify({ status: 'success', data: { user: signedInUser } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/docs/all.json')) {
        return new Response('unavailable', { status: 503 });
      }
      return new Response(JSON.stringify({ status: 'OK' }), { status: 200 });
    });

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Care works better, together.' })).toBeTruthy();
    expect(screen.getByText(/Gateway contract could not be loaded/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /laboratory/i })).toBeTruthy();
  });
});

describe('triage action reason', () => {
  // Clinical / EMR is registered in the Gateway (M3), so the old "not registered in the Gateway" reason
  // was false. The screen is held because the contract marks its operations proposed.
  it('explains that Clinical / EMR is registered but proposed, not unregistered', () => {
    const triage = STAFF_PORTALS.flatMap((portal) => portal.areas).flatMap((area) => area.actions)
      .find((action) => action.id === 'triage');
    expect(triage).toBeDefined();
    expect(triage?.comingSoon?.en).toContain('registered in the Gateway');
    expect(triage?.comingSoon?.en).toContain('proposed');
    expect(triage?.comingSoon?.en).not.toContain('is not registered in the Gateway');
    expect(triage?.comingSoon?.fr).toContain('enregistrée dans la passerelle');
    expect(triage?.comingSoon?.fr).not.toContain('n’est pas enregistrée');
  });
});
