import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import App from './App';

const contract = {
  openapi: '3.0.3',
  info: { title: 'ClinicCare API Gateway', version: '1.0.0' },
  paths: {
    '/api/v1/PatientServices': {
      get: {
        tags: ['M1 — Patient Management'],
        summary: 'Search for patients',
      },
    },
  },
};

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  sessionStorage.clear();
  fetchMock.mockImplementation(async (input) => {
    const url = String(input);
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
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('ClinicCare module hub', () => {
  it('loads the hub and opens a module workspace', async () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: 'A clearer view of care.' }),
    ).toBeTruthy();

    fireEvent.click(screen.getAllByRole('link', { name: /patients/i })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Patients' })).toBeTruthy();
    });
    expect(screen.getByText('Search for patients')).toBeTruthy();
  });
});
