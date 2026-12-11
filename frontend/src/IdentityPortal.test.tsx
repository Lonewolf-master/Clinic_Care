import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ACCESS_TOKEN_KEY } from './api';
import { AdminWorkspace, type IdentityUser } from './IdentityPortal';

const admin: IdentityUser = {
  userId: '00000000-0000-4000-8000-000000000001',
  username: 'admin_one',
  fullName: 'Admin One',
  role: 'ADMIN',
  roles: ['ADMIN'],
  profiles: ['ADMIN'],
  permissions: ['IDENTITY_LIST_USERS', 'IDENTITY_VIEW_AUDIT'],
  deniedPermissions: [],
  isActive: true,
  activatedAt: new Date().toISOString(),
  activationStatus: 'ACTIVE',
};

const nurse: IdentityUser = {
  ...admin,
  userId: '00000000-0000-4000-8000-000000000002',
  username: 'nurse_amina',
  fullName: 'Amina Nurse',
  role: 'NURSE',
  roles: ['NURSE'],
  profiles: ['NURSE'],
  permissions: ['register', 'search'],
  activationStatus: 'PENDING',
};

const fetchMock = vi.fn<typeof fetch>();

function response(data: unknown) {
  return new Response(JSON.stringify({ data }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  sessionStorage.clear();
  sessionStorage.setItem(ACCESS_TOKEN_KEY, 'test-access-token');
  fetchMock.mockImplementation(async (input) => {
    const url = new URL(String(input), 'http://localhost');
    const page = Number(url.searchParams.get('page') ?? '1');
    if (url.pathname === '/api/v1/users/permissions') {
      return response({ availableProfiles: [{ id: 'ADMIN', name: 'Admin', roles: ['ADMIN'], permissions: [] }] });
    }
    if (url.pathname === '/api/v1/users') {
      return response({
        items: page === 1 ? [admin] : [nurse],
        pagination: { page, pageSize: 1, total: 2, totalPages: 2 },
      });
    }
    if (url.pathname === '/api/v1/audit-logs') {
      return response({
        items: [{
          auditId: String(page),
          userId: admin.userId,
          timestamp: `2026-01-0${page}T00:00:00.000Z`,
          action: page === 1 ? 'USER_CREATED' : 'USER_ACTIVATED',
          resourceType: 'USER',
          outcome: 'SUCCESS',
        }],
        pagination: { page, pageSize: 1, total: 2, totalPages: 2 },
      });
    }
    return response({});
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('Admin workspace', () => {
  it('links Admin users with Billing tariff permissions to the Billing workspace', async () => {
    render(
      <MemoryRouter>
        <AdminWorkspace
          user={{ ...admin, permissions: [...admin.permissions, 'BILLING_VIEW_TARIFFS'] }}
          onLogout={vi.fn()}
        />
      </MemoryRouter>,
    );

    const billingLink = await screen.findByRole('link', { name: 'Billing tariffs' });
    expect(billingLink.getAttribute('href')).toBe('/billing');
  });

  it('paginates through all users and audit records', async () => {
    render(<MemoryRouter><AdminWorkspace user={admin} onLogout={vi.fn()} /></MemoryRouter>);

    expect(await screen.findByText('Admin One')).toBeTruthy();
    expect(screen.getByText('2 accounts · page 1 of 2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Amina Nurse')).toBeTruthy();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/users?page=2'),
      expect.any(Object),
    ));

    fireEvent.click(screen.getByRole('button', { name: 'Audit history' }));
    expect(await screen.findByText('USER_CREATED')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('USER_ACTIVATED')).toBeTruthy();
  });
});
