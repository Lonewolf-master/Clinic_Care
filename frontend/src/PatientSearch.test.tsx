import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ACCESS_TOKEN_KEY } from './api';
import { PatientSearchPage } from './PatientSearch';

const fetchMock = vi.fn<typeof fetch>();

function renderSearch() {
  return render(
    <MemoryRouter>
      <PatientSearchPage language="en" backTo="/portals/nurse/work/patient-registration" />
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
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('patient record search', () => {
  it('searches with the implementation query and paginates returned patient records', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(String(input));
      const page = Number(url.searchParams.get('page'));
      return new Response(JSON.stringify({
        status: 'success',
        data: [{
          patientId: `00000000-0000-4000-8000-00000000000${page}`,
          firstName: page === 1 ? 'Amina' : 'Benoit',
          lastName: 'Example',
          status: 'ACTIVE',
        }],
        meta: { page, pageSize: 20, total: 21 },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });

    renderSearch();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search' }), {
      target: { value: 'Ami' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search records' }));

    expect(await screen.findByText('Amina Example')).toBeTruthy();
    const firstCall = fetchMock.mock.calls[0];
    const firstUrl = new URL(String(firstCall[0]));
    expect(firstUrl.pathname).toBe('/api/v1/PatientServices');
    expect(firstUrl.searchParams.get('q')).toBe('Ami');
    expect(firstUrl.searchParams.get('page')).toBe('1');
    expect(firstUrl.searchParams.get('pageSize')).toBe('20');
    expect(firstCall[1]?.headers).toMatchObject({
      Accept: 'application/json',
      Authorization: 'Bearer staff-access-token',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Benoit Example')).toBeTruthy();
    expect(new URL(String(fetchMock.mock.calls[1][0])).searchParams.get('page')).toBe('2');
  });

  it('normalizes the documented paginated response shape', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      status: 'success',
      data: {
        items: [{ patientId: 'patient-1', name: 'Mina Example', status: 'active' }],
        pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
      },
      meta: {},
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    renderSearch();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search' }), {
      target: { value: 'Mina' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search records' }));

    expect(await screen.findByText('Mina Example')).toBeTruthy();
  });

  it('shows API errors instead of presenting a successful empty search', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      error: { message: 'Search text must contain at least three characters.' },
    }), { status: 400, headers: { 'Content-Type': 'application/json' } }));

    renderSearch();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search' }), {
      target: { value: 'ab' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search records' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Search text must contain at least three characters.',
    );
    expect(screen.queryByText('0 records found')).toBeNull();
  });

  it('does not send an unfiltered request when the service requires a search criterion', async () => {
    renderSearch();
    fireEvent.click(screen.getByRole('button', { name: 'Search records' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Enter a search term');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
