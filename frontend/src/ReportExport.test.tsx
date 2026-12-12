import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ACCESS_TOKEN_KEY } from './api';
import { ReportExportPage } from './ReportExport';

const fetchMock = vi.fn<typeof fetch>();
const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
const originalAnchorClick = Object.getOwnPropertyDescriptor(HTMLAnchorElement.prototype, 'click');

function renderExport(permissions = ['REPORT_EXPORT', 'REPORT_CLINICAL_ATTENDANCE']) {
  return render(
    <MemoryRouter>
      <ReportExportPage language="en" permissions={permissions} backTo="/portals/doctor/work/clinical-reports" />
    </MemoryRouter>,
  );
}

function errorResponse(status: number, message: string) {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  sessionStorage.clear();
  sessionStorage.setItem(ACCESS_TOKEN_KEY, 'report-access-token');
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:report') });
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

describe('report export workflow', () => {
  it('sends the typed date-range request and downloads the report file', async () => {
    fetchMock.mockResolvedValue(new Response('date,total\n2026-01-01,3\n', {
      status: 200,
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': 'attachment; filename="attendance.csv"',
        'X-Export-Id': 'export-123',
      },
    }));

    renderExport();
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-01-31' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate and download' }));

    expect((await screen.findByRole('status')).textContent).toContain('Report downloaded. (export-123)');
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/api/v1/reports/export');
    expect(init?.headers).toMatchObject({
      Authorization: 'Bearer report-access-token',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      reportType: 'clinical_attendance',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      format: 'CSV',
      language: 'EN',
    });
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);
  });

  it('shows authorization failures and does not download an error response', async () => {
    fetchMock.mockResolvedValue(errorResponse(403, 'The selected report is not allowed.'));

    renderExport();
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-01-31' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate and download' }));

    expect((await screen.findByRole('alert')).textContent).toBe('The selected report is not allowed.');
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled();
  });

  it('does not offer report types without their corresponding view permission', () => {
    renderExport(['REPORT_EXPORT', 'REPORT_CLINICAL_ATTENDANCE']);

    expect(screen.getByRole('option', { name: 'Clinical attendance' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'Financial revenue' })).toBeNull();
  });

  it('does not call the API when the selected date range is reversed', async () => {
    renderExport();
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-02-01' } });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-01-31' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate and download' }));

    expect((await screen.findByRole('alert')).textContent).toBe('The end date must not be earlier than the start date.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
