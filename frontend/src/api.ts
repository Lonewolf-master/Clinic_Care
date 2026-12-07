import type {
  ApiOperationEntry,
  HttpMethod,
  ModuleDefinition,
  OpenApiDocument,
  OpenApiOperation,
  OpenApiSchema,
} from './types';

export const API_BASE_URL = (
  import.meta.env.VITE_API_GATEWAY_URL ||
  (import.meta.env.DEV ? '' : window.location.origin)
).replace(/\/+$/, '');
export const API_DOCS_URL = `${API_BASE_URL}/api-docs/`;

export const ACCESS_TOKEN_KEY = 'cliniccare.session.access-token.v1';

export const MODULES: ModuleDefinition[] = [
  {
    id: 'gateway',
    name: 'API Gateway',
    shortName: 'Gateway',
    description: 'Gateway health and unified API contract operations.',
    icon: 'identity',
    accent: 'teal',
    available: true,
    tag: 'Gateway',
    routePrefix: '/health',
  },
  {
    id: 'patients',
    name: 'M1 — Patient Management',
    shortName: 'Patients',
    description: 'Patient records, identity details, photos and history.',
    icon: 'patient',
    accent: 'teal',
    available: true,
    tag: 'M1 — Patient Management',
    routePrefix: '/api/v1/PatientServices',
  },
  {
    id: 'appointments',
    name: 'M2 — Appointment & Queue',
    shortName: 'Appointments',
    description: 'Appointment calendars, check-in, queue and clinic schedule.',
    icon: 'calendar',
    accent: 'blue',
    available: true,
    tag: 'M2 — Appointment & Queue',
    routePrefix: '/api/v1/appointments',
  },
  {
    id: 'pharmacy',
    name: 'M5 — Pharmacy & Inventory',
    shortName: 'Pharmacy',
    description: 'Medicine catalogue, inventory, prescription queue and dispensing.',
    icon: 'pharmacy',
    accent: 'green',
    available: true,
    tag: 'M5 — Pharmacy & Inventory',
    routePrefix: '/api/v1/drugs',
  },
  {
    id: 'billing',
    name: 'M6 — Billing & Invoicing',
    shortName: 'Billing',
    description: 'Service tariffs, invoices, invoice items and payments.',
    icon: 'billing',
    accent: 'amber',
    available: true,
    tag: 'M6 — Billing & Invoicing',
    routePrefix: '/api/v1/billing',
  },
  {
    id: 'reporting',
    name: 'M7 — Reporting & Analytics',
    shortName: 'Reporting',
    description: 'Role-scoped dashboards, operational reports and exports.',
    icon: 'reporting',
    accent: 'violet',
    available: true,
    tag: 'M7 — Reporting & Analytics',
    routePrefix: '/api/v1/reports',
  },
  {
    id: 'notifications',
    name: 'M8 — Notifications & Alerts',
    shortName: 'Notifications',
    description: 'Notification queue, delivery status, templates and retries.',
    icon: 'notifications',
    accent: 'rose',
    available: true,
    tag: 'M8 — Notifications & Alerts',
    routePrefix: '/api/v1/notifications',
  },
  {
    id: 'identity',
    name: 'M9 — Identity, Access & Audit',
    shortName: 'Identity',
    description: 'Authentication, users, access control and audit operations.',
    icon: 'identity',
    accent: 'slate',
    available: true,
    tag: 'M9 — Identity, Access & Audit',
    routePrefix: '/api/v1/auth',
  },
  {
    id: 'clinical',
    name: 'Clinical & EMR',
    shortName: 'Clinical',
    description: 'Consultations, vitals, diagnoses and clinical encounters.',
    icon: 'clinical',
    accent: 'cyan',
    available: false,
  },
  {
    id: 'laboratory',
    name: 'Laboratory',
    shortName: 'Laboratory',
    description: 'Test catalogue, worklists, results and validation.',
    icon: 'laboratory',
    accent: 'orange',
    available: true,
    tag: 'M4 — Laboratory',
    routePrefix: '/api/v1/lab-requests',
  },
  {
    id: 'maternity',
    name: 'Maternity & ANC',
    shortName: 'Maternity',
    description: 'Antenatal enrollment, visits and maternity workflows.',
    icon: 'maternity',
    accent: 'pink',
    available: true,
    tag: 'M10 — Maternity & ANC',
    routePrefix: '/api/v1/maternity',
  },
  {
    id: 'sync',
    name: 'Synchronization',
    shortName: 'Sync',
    description: 'Offline queue and synchronization conflict handling.',
    icon: 'sync',
    accent: 'gray',
    available: false,
  },
];

const METHODS: HttpMethod[] = ['get', 'post', 'put', 'patch', 'delete'];

export async function fetchOpenApi(signal?: AbortSignal): Promise<OpenApiDocument> {
  const response = await fetch(`${API_BASE_URL}/docs/all.json`, {
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!response.ok) {
    throw new Error(`Gateway OpenAPI returned HTTP ${response.status}`);
  }
  return response.json() as Promise<OpenApiDocument>;
}

export async function checkGateway(signal?: AbortSignal): Promise<boolean> {
  const response = await fetch(`${API_BASE_URL}/health`, {
    headers: { Accept: 'application/json' },
    signal,
  });
  return response.ok;
}

export function listOperations(document: OpenApiDocument): ApiOperationEntry[] {
  const operations: ApiOperationEntry[] = [];
  for (const [path, pathItem] of Object.entries(document.paths ?? {})) {
    for (const method of METHODS) {
      const operation = pathItem[method] as OpenApiOperation | undefined;
      if (!operation) continue;
      operations.push({
        method,
        path,
        operation,
        module: operation.tags?.[0] ?? 'API Gateway',
      });
    }
  }
  return operations;
}

function resolveReference(schema: OpenApiSchema, document: OpenApiDocument): OpenApiSchema {
  if (!schema.$ref) return schema;
  const referenceName = schema.$ref.split('/').pop();
  return (referenceName && document.components?.schemas?.[referenceName]) || {};
}

export function makeExample(
  inputSchema: OpenApiSchema | undefined,
  document: OpenApiDocument,
  depth = 0,
): unknown {
  if (!inputSchema || depth > 5) return {};
  const schema = resolveReference(inputSchema, document);
  if (schema.example !== undefined) return schema.example;
  if (schema.default !== undefined) return schema.default;
  if (schema.enum?.length) return schema.enum[0];
  if (schema.type === 'object' || schema.properties) {
    return Object.fromEntries(
      Object.entries(schema.properties ?? {}).map(([key, value]) => [
        key,
        makeExample(value, document, depth + 1),
      ]),
    );
  }
  if (schema.type === 'array') {
    return schema.items ? [makeExample(schema.items, document, depth + 1)] : [];
  }
  if (schema.type === 'integer' || schema.type === 'number') {
    return schema.minimum ?? 0;
  }
  if (schema.type === 'boolean') return false;
  if (schema.format === 'date') return new Date().toISOString().slice(0, 10);
  if (schema.format === 'date-time') return new Date().toISOString();
  if (schema.format === 'email') return 'name@example.com';
  if (schema.format === 'uuid') return '00000000-0000-4000-8000-000000000000';
  if (schema.type === 'string') return '';
  return {};
}

export function isProposedOperation(operation: OpenApiOperation): boolean {
  const decisionStatus = operation['x-decision-status'];
  // "implemented" marks an operation the service performs today with documented defaults for open decisions.
  if (decisionStatus && !/^\s*(approved|implemented)\b/i.test(decisionStatus)) return true;
  return /\bproposed\b/i.test(`${operation.summary ?? ''} ${operation.description ?? ''}`);
}

export function getOperationMediaType(operation: OpenApiOperation): string | undefined {
  return Object.keys(operation.requestBody?.content ?? {})[0];
}

export function getOperationSchema(
  operation: OpenApiOperation,
  mediaType?: string,
): OpenApiSchema | undefined {
  const content = operation.requestBody?.content ?? {};
  const selectedType = mediaType ?? Object.keys(content)[0];
  return selectedType ? content[selectedType]?.schema : undefined;
}

export function hasBearerAuth(operation: OpenApiOperation): boolean {
  if (operation.security) {
    return operation.security.some((scheme) => 'bearerAuth' in scheme);
  }
  return true;
}

export function buildRequestUrl(
  pathTemplate: string,
  parameters: Array<{ parameter: { name?: string; in?: string }; value: string }>,
): { url: URL; headers: Record<string, string>; missingPathParameter?: string } {
  const pathParameters = parameters.filter(({ parameter }) => parameter.in === 'path');
  let resolvedPath = pathTemplate;
  for (const { parameter, value } of pathParameters) {
    const name = parameter.name;
    if (!name || !value.trim()) return { url: new URL(API_BASE_URL || window.location.origin), headers: {}, missingPathParameter: name ?? 'path parameter' };
    resolvedPath = resolvedPath.replace(`{${name}}`, encodeURIComponent(value.trim()));
  }

  const url = new URL(`${API_BASE_URL}${resolvedPath}`, window.location.origin);
  const headers: Record<string, string> = {};
  for (const { parameter, value } of parameters) {
    if (!parameter.name || !value.trim() || parameter.in === 'path') continue;
    if (parameter.in === 'query') url.searchParams.set(parameter.name, value.trim());
    if (parameter.in === 'header') headers[parameter.name] = value.trim();
  }
  return { url, headers };
}
