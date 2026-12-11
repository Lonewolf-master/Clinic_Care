import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
  activeRole: 'NURSE',
  roles: ['NURSE', 'LABORATORY'],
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
const cashierUser: IdentityUser = {
  ...signedInUser,
  role: 'CASHIER',
  roles: ['CASHIER'],
  profiles: ['CASHIER'],
  permissions: [
    'BILLING_LIST_INVOICES',
    'BILLING_GET_INVOICE',
    'BILLING_VIEW_TARIFFS',
    'BILLING_RECORD_PAYMENT',
    'BILLING_ADD_INVOICE_ITEM',
  ],
};
let currentUser: IdentityUser = signedInUser;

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
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['patientId'],
                properties: {
                  patientId: { type: 'string' },
                  slotId: { type: 'string' },
                  reason: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
    '/api/v1/appointments/{id}/cancel': {
      put: {
        tags: ['M2 — Appointment & Queue'],
        summary: 'Cancel an appointment',
        'x-decision-status': 'proposed',
      },
    },
    '/api/v1/billing/invoices': {
      get: {
        tags: ['M6 — Billing & Invoicing'],
        summary: 'List invoices',
      },
    },
  },
};

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  currentUser = signedInUser;
  sessionStorage.clear();
  sessionStorage.setItem(ACCESS_TOKEN_KEY, 'test-access-token');
  sessionStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, 'test-refresh-token');
  fetchMock.mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith('/api/v1/auth/me')) {
      return new Response(JSON.stringify({ status: 'success', data: { user: currentUser } }), {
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
    if (url.endsWith('/api/v1/auth/switch-role')) {
      const request = JSON.parse(String(init?.body)) as { role: string };
      return new Response(JSON.stringify({
        status: 'success',
        data: {
          accessToken: 'switched-access-token',
          activeRole: request.role,
          user: { ...currentUser, role: request.role, activeRole: request.role },
        },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.includes('/api/v1/billing/invoices')) {
      return new Response(JSON.stringify({
        data: [],
        meta: {
          correlationId: '00000000-0000-4000-8000-000000000001',
          page: { limit: 25, offset: 0, total: '0' },
        },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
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

describe('ClinicCare portal workspaces', () => {
  it('opens an appointments workspace from the dashboard card with actions limited by effective permissions', async () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('link', { name: /Appointments & Queue/i }));

    expect(await screen.findByRole('heading', { name: 'Appointments & check-in' })).toBeTruthy();
    expect(screen.getByText('Book an appointment')).toBeTruthy();
    expect((await screen.findAllByText('Available')).length).toBeGreaterThan(0);
  });

  it('shows the PNG header with notifications and the signed-in profile', async () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('link', { name: 'Notifications' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Amina Example/i })).toBeTruthy();
    // Swagger documentation and API tools stay admin-only.
    expect(screen.queryByRole('link', { name: /Swagger documentation/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /API tools/i })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Administration' })).toBeNull();
  });

  it('opens the patient search tab from the dashboard Patient Management card', async () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('link', { name: /Patient Management/i }));

    expect(await screen.findByRole('heading', { name: 'Patient registration' })).toBeTruthy();
    fireEvent.click((await screen.findAllByRole('link', { name: /open workflow/i }))[0]);

    expect(await screen.findByRole('heading', { name: 'Search patient records' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Search' })).toBeTruthy();
  });

  it('opens the patient registration tab from the dashboard Patient Management card', async () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('link', { name: /Patient Management/i }));

    expect(await screen.findByRole('heading', { name: 'Patient registration' })).toBeTruthy();
    fireEvent.click((await screen.findAllByRole('link', { name: /open workflow/i }))[1]);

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

    expect(await screen.findByText(/Could not load the Gateway API contract/i)).toBeTruthy();
    expect(await screen.findByRole('link', { name: /Patient Management/i })).toBeTruthy();
    expect(document.querySelector('.portal-card-grid')).toBeTruthy();
  });

  it('opens the permission-scoped Billing workspace from the Billing & Payments card', async () => {
    currentUser = cashierUser;
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('link', { name: /Billing & Payments/i }));

    expect(await screen.findByRole('heading', { name: 'Billing workspace' })).toBeTruthy();
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([input]) => String(input).includes('/api/v1/billing/invoices?'))).toBe(true);
    });
  });
});

const adminUser: IdentityUser = {
  ...signedInUser,
  username: 'admin_one',
  fullName: 'Admin One',
  role: 'ADMIN',
  activeRole: 'ADMIN',
  roles: ['ADMIN'],
  profiles: ['ADMIN'],
  permissions: [
    'IDENTITY_CREATE_USER', 'IDENTITY_LIST_USERS', 'IDENTITY_EDIT_USER', 'IDENTITY_UNLOCK_USER',
    'IDENTITY_RESET_PASSWORD', 'IDENTITY_RESET_MFA', 'IDENTITY_RESEND_INVITATION', 'IDENTITY_VIEW_AUDIT',
    'IDENTITY_GRANT_HIGH_RISK',
  ],
  deniedPermissions: [],
};

describe('portal landing by role (admin portal and staff portal are separate)', () => {
  it('an administrator lands in the admin workspace (unchanged admin UI), never the staff home', async () => {
    currentUser = adminUser;
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/auth/me')) {
        return new Response(JSON.stringify({ status: 'success', data: { user: adminUser } }), {
          status: 200, headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/v1/users') && url.includes('permissions')) {
        return new Response(JSON.stringify({ status: 'success', data: { availableProfiles: [], profiles: [], roles: [], items: [] } }), {
          status: 200, headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/v1/users')) {
        return new Response(JSON.stringify({ status: 'success', data: { items: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } } }), {
          status: 200, headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/v1/audit-logs')) {
        return new Response(JSON.stringify({ status: 'success', data: { items: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } } }), {
          status: 200, headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ status: 'OK' }), { status: 200 });
    });

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: /Good day, Admin/ })).toBeTruthy();
    expect(document.querySelector('.admin-workspace')).toBeTruthy();
    expect(document.querySelector('.portal-card-grid')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Staff portal' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Administration' })).toBeTruthy();
  });

  it('every other staff member lands on the unified portal home (PNG design)', async () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByPlaceholderText('Find a setting or module...')).toBeTruthy();
    expect(document.querySelector('.portal-card-grid')).toBeTruthy();
    expect(document.querySelector('.admin-workspace')).toBeNull();
  });
});

describe('workspace action workflows', () => {
  it('runs a workspace action as an input workflow and submits recorded values', async () => {
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const json = (payload: unknown, status = 200) =>
        new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
      if (url.endsWith('/docs/all.json')) return json(contract);
      if (url.endsWith('/health')) return json({});
      if (url.endsWith('/api/v1/auth/me')) return json({ status: 'success', data: { user: currentUser } });
      if (url.includes('/api/v1/users') && url.includes('permissions')) return json({ permissions: currentUser.permissions });
      if (url.includes('/api/v1/appointments') && (init?.method ?? 'GET').toUpperCase() === 'POST') {
        return json({ appointmentId: 'apt-9', status: 'BOOKED' }, 201);
      }
      return json({ page: { limit: 25, offset: 0, total: '0' }, results: [] });
    });

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('link', { name: /Appointments & Queue/i }));
    const bookCard = (await screen.findByRole('heading', { name: 'Book an appointment' })).closest('article');
    expect(bookCard).toBeTruthy();
    fireEvent.click(await within(bookCard as HTMLElement).findByRole('link', { name: /open workflow/i }));

    // Input fields render from the contract schema.
    await screen.findByLabelText(/^patientId/i);
    fireEvent.change(screen.getByLabelText(/^patientId/i), { target: { value: 'P-100' } });
    fireEvent.change(screen.getByLabelText(/^slotId/i), { target: { value: 'SLOT-3' } });

    // Submitting a write action asks for confirmation, then records the values.
    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }));
    fireEvent.click(await screen.findByRole('button', { name: /confirm and submit/i }));
    await screen.findByRole('heading', { name: /server response · 201/i });

    const call = fetchMock.mock.calls.find(([input, init]) =>
      String(input).includes('/api/v1/appointments') && (init?.method ?? '').toUpperCase() === 'POST');
    expect(call).toBeTruthy();
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ patientId: 'P-100', slotId: 'SLOT-3' });
  });

  it('lets a proposed action open its workflow with the confirmation notice', async () => {
    render(
      <MemoryRouter initialEntries={['/portals/nurse/work/appointments-queue']}>
        <App />
      </MemoryRouter>,
    );

    const cancelCard = (await screen.findByRole('heading', { name: 'Cancel an appointment' })).closest('article');
    expect(cancelCard).toBeTruthy();
    fireEvent.click(await within(cancelCard as HTMLElement).findByRole('link', { name: /open workflow/i }));

    await screen.findByText(/runs for system testing while its final approval is confirmed/i);
    expect(screen.getByRole('heading', { name: 'Cancel an appointment' })).toBeTruthy();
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
describe('production-facing UI and restored admin tools', () => {
  const adminApiMocks = async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/api/v1/auth/me')) {
      return new Response(JSON.stringify({ status: 'success', data: { user: adminUser } }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/api/v1/users') && url.includes('permissions')) {
      return new Response(JSON.stringify({
        status: 'success',
        data: {
          availableProfiles: [{ id: 'RECEPTION', name: 'Reception', roles: ['NURSE'], permissions: ['get'] }],
          permissions: [{ code: 'get', portal: 'patients', roles: ['NURSE'] }],
        },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.includes('/api/v1/users')) {
      return new Response(JSON.stringify({ status: 'success', data: { items: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } } }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ status: 'OK' }), { status: 200 });
  };

  it('action cards and workflows never expose API endpoints or documentation links', async () => {
    render(
      <MemoryRouter initialEntries={['/portals/nurse/work/appointments-queue']}>
        <App />
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { name: 'Appointments & queue' });
    expect(document.querySelector('.portal-endpoint')).toBeNull();
    expect(document.body.textContent ?? '').not.toMatch(/\/api\/v1\//);
  });

  it('create account runs in People & access with sub-permissions and verification-code delivery options', async () => {
    currentUser = adminUser;
    fetchMock.mockImplementation(adminApiMocks);

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Create account' }));

    await screen.findByRole('heading', { name: 'Create account' });
    expect(screen.getByText('Permissions & sub-permissions')).toBeTruthy();
    expect(screen.getByText('Account activation')).toBeTruthy();
    expect(screen.getByLabelText(/Send the verification code by email/i)).toBeTruthy();
    expect(screen.getByLabelText(/Send the verification code by SMS/i)).toBeTruthy();
    // The old merged User Settings tab is gone; create account stays inside People & access.
    expect(screen.queryByRole('button', { name: 'User Settings' })).toBeNull();
    expect(screen.queryByText('Profile Settings')).toBeNull();
  });

  it('admin reaches the Security monitor from the admin workspace', async () => {
    currentUser = adminUser;
    fetchMock.mockImplementation(adminApiMocks);

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('link', { name: 'Security' }));
    await screen.findByText('Security policy');
    expect(screen.getByText('Sessions')).toBeTruthy();
  });

  it('admin reaches the Backup & Recovery monitor from the admin workspace', async () => {
    currentUser = adminUser;
    fetchMock.mockImplementation(adminApiMocks);

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('link', { name: 'Backup & Recovery' }));
    await screen.findByText('Backup status');
    expect(screen.getByText('Backup runs')).toBeTruthy();
    expect(screen.getByText('Restore drills')).toBeTruthy();
  });

  it('the nav-bar profile opens User settings with the profile photo panel', async () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Amina Example/ }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'User settings' }));

    await screen.findByRole('heading', { name: 'User settings' });
    expect(screen.getByText('Profile photo')).toBeTruthy();
  });
});
