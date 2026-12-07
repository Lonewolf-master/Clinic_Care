import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildRequestUrl,
  checkGateway,
  fetchOpenApi,
  getOperationMediaType,
  getOperationSchema,
  hasBearerAuth,
  isProposedOperation,
  listOperations,
  makeExample,
} from './api';
import type { OpenApiDocument, OpenApiOperation } from './types';

const document: OpenApiDocument = {
  openapi: '3.0.3',
  info: { title: 'ClinicCare test API', version: '1.0.0' },
  paths: {
    '/api/v1/patients/{patientId}': {
      get: { tags: ['M1 — Patient Management'], summary: 'Get patient' },
    },
  },
  components: {
    schemas: {
      Patient: {
        type: 'object',
        properties: {
          name: { type: 'string', example: 'Amina' },
          active: { type: 'boolean', default: true },
          visits: { type: 'array', items: { type: 'integer', minimum: 1 } },
        },
      },
    },
  },
};

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('Gateway API helpers', () => {
  it('loads the unified API contract and reports HTTP failures', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(document), { status: 200 }),
    );
    await expect(fetchOpenApi()).resolves.toEqual(document);

    fetchMock.mockResolvedValueOnce(new Response('', { status: 503 }));
    await expect(fetchOpenApi()).rejects.toThrow('HTTP 503');
  });

  it('checks Gateway health', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('', { status: 200 }))
      .mockResolvedValueOnce(new Response('', { status: 503 }));

    await expect(checkGateway()).resolves.toBe(true);
    await expect(checkGateway()).resolves.toBe(false);
  });

  it('lists contract operations with their module tags', () => {
    expect(listOperations(document)).toEqual([
      expect.objectContaining({
        method: 'get',
        path: '/api/v1/patients/{patientId}',
        module: 'M1 — Patient Management',
      }),
    ]);
  });

  it('creates examples from schemas and component references', () => {
    expect(
      makeExample({ $ref: '#/components/schemas/Patient' }, document),
    ).toEqual({ name: 'Amina', active: true, visits: [1] });
    expect(makeExample({ type: 'string', enum: ['active'] }, document)).toBe('active');
    expect(makeExample({ type: 'string', format: 'email' }, document)).toBe('name@example.com');
    expect(makeExample({ type: 'string', format: 'uuid' }, document)).toBe(
      '00000000-0000-4000-8000-000000000000',
    );
    expect(makeExample(undefined, document)).toEqual({});
  });

  it('reads request media types and bearer requirements', () => {
    const operation: OpenApiOperation = {
      requestBody: {
        content: { 'application/json': { schema: { type: 'object' } } },
      },
      security: [{ bearerAuth: [] }],
    };

    expect(getOperationMediaType(operation)).toBe('application/json');
    expect(getOperationSchema(operation)).toEqual({ type: 'object' });
    expect(hasBearerAuth(operation)).toBe(true);
    expect(hasBearerAuth({ security: [] })).toBe(false);
    expect(hasBearerAuth({})).toBe(true);
  });

  it('treats proposed and unresolved decision-status extensions as non-approved', () => {
    expect(isProposedOperation({ 'x-decision-status': 'proposed' })).toBe(true);
    expect(isProposedOperation({ 'x-decision-status': 'unresolved' })).toBe(true);
    expect(isProposedOperation({ 'x-decision-status': 'approved (INT-APT-01)' })).toBe(false);
    expect(isProposedOperation({ 'x-decision-status': 'implemented; ranges pending OD-MAT-01' })).toBe(false);
    expect(isProposedOperation({ 'x-decision-status': 'disabled unless PARTOGRAPH_ENABLED' })).toBe(true);
    expect(isProposedOperation({ summary: 'Proposed cancellation' })).toBe(true);
  });

  it('builds encoded paths, query strings, and headers', () => {
    const built = buildRequestUrl('/api/v1/patients/{patientId}', [
      { parameter: { name: 'patientId', in: 'path' }, value: 'patient / 1' },
      { parameter: { name: 'limit', in: 'query' }, value: '10' },
      { parameter: { name: 'X-Clinic', in: 'header' }, value: 'north' },
    ]);

    expect(built.url.pathname).toContain('/api/v1/patients/patient%20%2F%201');
    expect(built.url.searchParams.get('limit')).toBe('10');
    expect(built.headers).toEqual({ 'X-Clinic': 'north' });
    expect(
      buildRequestUrl('/api/v1/patients/{patientId}', [
        { parameter: { name: 'patientId', in: 'path' }, value: '' },
      ]).missingPathParameter,
    ).toBe('patientId');
  });
});
