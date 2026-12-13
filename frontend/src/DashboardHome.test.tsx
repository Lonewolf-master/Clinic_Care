import { describe, expect, it, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DashboardHome, HOME_MODULES, hasCardAccess } from './DashboardHome';
import type { IdentityUser } from './IdentityPortal';

afterEach(() => cleanup());

const baseUser = (over: Partial<IdentityUser> = {}): IdentityUser => ({
  userId: 'u-1',
  username: 'marie.ngono',
  fullName: 'Marie Ngono',
  profiles: [],
  roles: [],
  permissions: [],
  deniedPermissions: [],
  isActive: true,
  activationStatus: 'ACTIVE',
  ...over,
} as IdentityUser);

describe('unified dynamic portal dashboard', () => {
  it('shows only permitted service cards plus the universal ones', () => {
    const user = baseUser({ profiles: ['CASHIER'], permissions: ['BILLING_VIEW_TARIFFS', 'BILLING_LIST_INVOICES'] });
    render(<MemoryRouter><DashboardHome user={user} language="en" /></MemoryRouter>);

    expect(screen.getByText('Billing & Payments')).toBeTruthy();
    // Notifications and User settings live in the top navigation bar only — never as dashboard cards.
    expect(screen.queryByText('Notifications')).toBeNull();
    expect(screen.queryByText('My Profile')).toBeNull();
    expect(screen.queryByText('Pharmacy')).toBeNull();
    expect(screen.queryByText('Laboratory')).toBeNull();
    expect(screen.queryByText('Administration')).toBeNull();
  });

  it('does not show the Pharmacy card to a doctor who can read the formulary only to prescribe', () => {
    const user = baseUser({ profiles: ['DOCTOR'], permissions: ['VIEW_ENCOUNTER', 'CREATE_PRESCRIPTION', 'VIEW_FORMULARY'] });
    render(<MemoryRouter><DashboardHome user={user} language="en" /></MemoryRouter>);
    expect(screen.queryByText('Pharmacy')).toBeNull();
    cleanup();
    const pharmacist = baseUser({ profiles: ['PHARMACY'], permissions: ['VIEW_FORMULARY', 'VIEW_PRESCRIPTIONS', 'DISPENSE'] });
    render(<MemoryRouter><DashboardHome user={pharmacist} language="en" /></MemoryRouter>);
    expect(screen.getAllByText('Pharmacy').length).toBeGreaterThan(0);
  });

  it('denied permissions remove access even when granted', () => {
    const user = baseUser({
      permissions: ['VIEW_FORMULARY', 'DISPENSE'],
      deniedPermissions: ['VIEW_FORMULARY', 'DISPENSE'],
    });
    expect(hasCardAccess({ anyOf: ['VIEW_FORMULARY'] }, user)).toBe(false);
  });

  it('an administrator sees every module card', () => {
    const allCodes = HOME_MODULES.flatMap((card) => card.access.anyOf ?? []);
    const user = baseUser({ profiles: ['ADMIN'], permissions: allCodes });
    render(<MemoryRouter><DashboardHome user={user} language="en" /></MemoryRouter>);
    for (const card of HOME_MODULES) {
      expect(screen.getAllByText(card.name.en).length).toBeGreaterThan(0);
    }
  });

  it('filters cards with the module search', () => {
    const allCodes = HOME_MODULES.flatMap((card) => card.access.anyOf ?? []);
    const user = baseUser({ profiles: ['ADMIN'], permissions: allCodes });
    render(<MemoryRouter><DashboardHome user={user} language="en" /></MemoryRouter>);
    fireEvent.change(screen.getByPlaceholderText('Find a setting or module...'), { target: { value: 'maternity' } });
    expect(screen.getByText('Maternity')).toBeTruthy();
    expect(screen.queryByText('Pharmacy')).toBeNull();
  });
});
