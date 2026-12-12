const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const YAML = require('yaml');
const gatewayOpenApi = require('../../gateway/api-gateway/src/config/gateway.openapi.json');
const services = require('../../gateway/api-gateway/src/config/services.json');
const {
  buildUnifiedGatewaySpec,
  isExposedViaGateway,
  toGatewayPath,
} = require('../../gateway/api-gateway/src/config/openapi.aggregator');

const platformRoot = path.resolve(__dirname, '../..');
const gatewayConfigDir = path.resolve(platformRoot, 'gateway/api-gateway/src/config');
const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'options', 'head']);

const routeModules = [
  { slug: 'appointment-service', file: 'services/appointment-service/src/routes/appointments.js', factory: 'appointmentRoutes', mount: '/api', mountFile: 'services/appointment-service/src/app.js', evidence: "app.use(config.apiPrefix || '/', api)" },
  { slug: 'appointment-service', file: 'services/appointment-service/src/routes/queue.js', factory: 'queueRoutes', mount: '/api', mountFile: 'services/appointment-service/src/app.js', evidence: "app.use(config.apiPrefix || '/', api)" },
  { slug: 'appointment-service', file: 'services/appointment-service/src/routes/schedule-config.js', factory: 'scheduleConfigRoutes', mount: '/api', mountFile: 'services/appointment-service/src/app.js', evidence: "app.use(config.apiPrefix || '/', api)" },
  { slug: 'pharmacy-service', file: 'services/pharmacy-service/src/routes/drugs.js', factory: 'drugRoutes', mount: '/api/v1/drugs', mountFile: 'services/pharmacy-service/src/app.js', evidence: "app.use('/api/v1/drugs'" },
  { slug: 'pharmacy-service', file: 'services/pharmacy-service/src/routes/inventory.js', factory: 'inventoryRoutes', mount: '/api/v1/inventory', mountFile: 'services/pharmacy-service/src/app.js', evidence: "app.use('/api/v1/inventory'" },
  { slug: 'pharmacy-service', file: 'services/pharmacy-service/src/routes/prescriptions.js', factory: 'prescriptionRoutes', mount: '/api/v1/prescriptions', mountFile: 'services/pharmacy-service/src/app.js', evidence: "app.use('/api/v1/prescriptions'" },
  { slug: 'billing-service', file: 'services/billing-service/src/routes/billing.routes.js', factory: 'createBillingRouter', mount: '/api/v1/billing', mountFile: 'services/billing-service/src/app.js', evidence: "app.use('/api/v1/billing'" },
  { slug: 'reporting-service', file: 'services/reporting-service/src/routes/reporting.routes.js', factory: 'createReportingRoutes', mount: '/api/v1/reports', mountFile: 'services/reporting-service/src/app.js', evidence: "app.use('/api/v1/reports'" },
  { slug: 'notification-service', file: 'services/notification-service/src/routes/notification.routes.js', factory: 'createNotificationRoutes', mount: '/api/v1/notifications', mountFile: 'services/notification-service/src/routes/index.js', evidence: "router.use('/api/v1/notifications'" },
  { slug: 'identity-service', file: 'services/identity-service/src/routes/auth.js', factory: 'authRoutes', mount: '/api/v1/auth', mountFile: 'services/identity-service/src/app.js', evidence: "app.use('/api/v1/auth'" },
  { slug: 'identity-service', file: 'services/identity-service/src/routes/users.js', factory: 'userRoutes', mount: '/api/v1/users', mountFile: 'services/identity-service/src/app.js', evidence: "app.use('/api/v1/users'" },
  { slug: 'identity-service', file: 'services/identity-service/src/routes/security.js', factory: 'securityRoutes', mount: '/api/v1/security', mountFile: 'services/identity-service/src/app.js', evidence: "app.use('/api/v1/security'" },
  { slug: 'identity-service', file: 'services/identity-service/src/routes/backup.js', factory: 'backupRoutes', mount: '/api/v1/backup', mountFile: 'services/identity-service/src/app.js', evidence: "app.use('/api/v1/backup'" },
  { slug: 'identity-service', file: 'services/identity-service/src/routes/audit.js', factory: 'auditRoutes', mount: '/api/v1/audit-logs', mountFile: 'services/identity-service/src/app.js', evidence: "app.use('/api/v1/audit-logs'" },
  { slug: 'patient-service', file: 'services/PatientService/src/routes/staff.routes.js', factory: 'staffRoutes', mount: '/api/v1/patients', mountFile: 'services/PatientService/src/app.js', evidence: "app.use('/api/v1/patients'" },
  { slug: 'patient-service', file: 'services/PatientService/src/routes/patientPortal.routes.js', factory: 'patientPortalRoutes', mount: '/api/v1', mountFile: 'services/PatientService/src/app.js', evidence: "app.use('/api/v1'," },
  { slug: 'laboratory-service', file: 'services/laboratory-service/src/routes/test-catalogue.js', factory: 'testCatalogueRoutes', mount: '/api/v1/test-catalogue', mountFile: 'services/laboratory-service/src/app.js', evidence: "app.use('/api/v1/test-catalogue'" },
  { slug: 'laboratory-service', file: 'services/laboratory-service/src/routes/lab-requests.js', factory: 'labRequestRoutes', mount: '/api/v1/lab-requests', mountFile: 'services/laboratory-service/src/app.js', evidence: "app.use('/api/v1/lab-requests'" },
  { slug: 'clinical-service', file: 'services/clinical-service/src/routes/encounters.js', factory: 'encounterRoutes', mount: '/api/v1/encounters', mountFile: 'services/clinical-service/src/app.js', evidence: "app.use('/api/v1/encounters'" },
  { slug: 'clinical-service', file: 'services/clinical-service/src/routes/encounters.js', factory: 'icd10Routes', mount: '/api/v1/icd10', mountFile: 'services/clinical-service/src/app.js', evidence: "app.use('/api/v1/icd10'" },
  { slug: 'maternity-service', file: 'services/maternity-service/src/routes/maternity.routes.js', factory: 'maternityRoutes', mount: '/api/v1/maternity', mountFile: 'services/maternity-service/src/app.js', evidence: "app.use('/api/v1/maternity'," },
];

const excludedFactories = new Set([
  'appointment-service:internalEventsRouter',
  'clinical-service:internalRoutes',
  'identity-service:internalRoutes',
  'laboratory-service:internalRoutes',
  'notification-service:createInternalRoutes',
  'notification-service:createRoutes',
  'patient-service:healthRoutes',
  'patient-service:patientPortalViewsRoutes',
  'patient-service:staffViewsRoutes',
  'pharmacy-service:internalRoutes',
]);

function normalizePath(routePath) {
  const withOpenApiParams = routePath.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
  return withOpenApiParams.length > 1 ? withOpenApiParams.replace(/\/+$/, '') : withOpenApiParams;
}

function joinPath(prefix, routePath) {
  const joined = `${prefix.replace(/\/+$/, '')}/${routePath.replace(/^\/+/, '')}`;
  return normalizePath(joined);
}

function readSpec(service) {
  const specPath = path.resolve(gatewayConfigDir, service.openApiFile);
  return YAML.parse(fs.readFileSync(specPath, 'utf8'));
}

function getOperations(spec) {
  return Object.entries(spec.paths || {}).flatMap(([routePath, pathItem]) =>
    Object.keys(pathItem)
      .filter((method) => HTTP_METHODS.has(method))
      .map((method) => ({
        method,
        path: normalizePath(routePath),
        implementationStatus: pathItem[method]['x-implementation-status'],
      })),
  );
}

function getImplementedRoutes() {
  return routeModules.flatMap((module) => {
    const sourcePath = path.resolve(platformRoot, module.file);
    const source = fs.readFileSync(sourcePath, 'utf8');
    const declaration = `export function ${module.factory}(`;
    const start = source.indexOf(declaration);
    assert.notEqual(start, -1, `${module.file} exports ${module.factory}`);
    const nextFactory = source.indexOf('\nexport function ', start + declaration.length);
    const factorySource = source.slice(start, nextFactory === -1 ? source.length : nextFactory);
    const routePattern = /\brouter\.(get|post|put|patch|delete|options|head)\s*\(\s*(['"`])([^'"`]+)\2/g;
    const routes = [...factorySource.matchAll(routePattern)].map((match) => ({
      service: module.slug,
      method: match[1],
      path: joinPath(module.mount, match[3]),
    }));

    const mountSource = fs.readFileSync(path.resolve(platformRoot, module.mountFile), 'utf8');
    assert.ok(mountSource.includes(module.evidence), `${module.mountFile} mounts ${module.factory} at ${module.mount}`);
    assert.ok(routes.length > 0, `${module.file} has route declarations in ${module.factory}`);
    return routes;
  });
}

function getRouteFactories() {
  const servicesRoot = path.resolve(platformRoot, 'services');
  const serviceSlugsByDirectory = new Map(services.map((service) => {
    const specPath = path.resolve(gatewayConfigDir, service.openApiFile);
    return [path.relative(servicesRoot, specPath).split(path.sep)[0], service.slug];
  }));
  const factories = [];
  for (const serviceDirectory of fs.readdirSync(servicesRoot, { withFileTypes: true })) {
    if (!serviceDirectory.isDirectory()) continue;
    const serviceSlug = serviceSlugsByDirectory.get(serviceDirectory.name);
    if (!serviceSlug) continue;
    const routesPath = path.resolve(platformRoot, 'services', serviceDirectory.name, 'src/routes');
    if (!fs.existsSync(routesPath)) continue;
    for (const entry of fs.readdirSync(routesPath, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
      const source = fs.readFileSync(path.join(routesPath, entry.name), 'utf8');
      for (const match of source.matchAll(/\bexport function (\w+)\s*\(/g)) {
        factories.push(`${serviceSlug}:${match[1]}`);
      }
    }
  }
  return factories;
}

const routeFactories = getRouteFactories();

function gatewayPathForDirectRoute(service, directPath) {
  const from = service.rewritePrefixFrom;
  const to = service.rewritePrefixTo;
  if (from && to && (directPath === to || directPath.startsWith(`${to}/`))) {
    return normalizePath(`${from}${directPath.slice(to.length)}`);
  }
  return directPath;
}

const serviceSpecs = new Map(services.map((service) => [service.slug, readSpec(service)]));
const implementedRoutes = getImplementedRoutes().map((route) => {
  const service = services.find((entry) => entry.slug === route.service);
  return { ...route, path: gatewayPathForDirectRoute(service, route.path) };
});

describe('Gateway and service API contract alignment', () => {
  it('classifies every service route factory as gateway-public or explicitly direct-only', () => {
    const declared = new Set(routeModules.map((module) => `${module.slug}:${module.factory}`));
    for (const factory of routeFactories) {
      assert.ok(declared.has(factory) || excludedFactories.has(factory), `${factory} needs an explicit gateway classification`);
    }
    for (const factory of declared) {
      assert.ok(routeFactories.includes(factory), `${factory} exists in a service route module`);
    }
  });

  it('uses the same-path local gateway URL and a declared API Gateway tag', () => {
    assert.deepEqual(gatewayOpenApi.servers, [
      { url: 'http://localhost:8000', description: 'Local API Gateway' },
    ]);
    assert.ok(gatewayOpenApi.tags.some((tag) => tag.name === 'API Gateway'));
    for (const pathItem of Object.values(gatewayOpenApi.paths)) {
      for (const [method, operation] of Object.entries(pathItem)) {
        if (HTTP_METHODS.has(method)) {
          assert.ok(operation.tags?.every((tag) => gatewayOpenApi.tags.some((entry) => entry.name === tag)));
        }
      }
    }
  });

  it('documents operation metadata and every templated path parameter', () => {
    for (const service of services) {
      const spec = serviceSpecs.get(service.slug);
      for (const [routePath, pathItem] of Object.entries(spec.paths || {})) {
        for (const [method, operation] of Object.entries(pathItem)) {
          if (!HTTP_METHODS.has(method)) continue;
          assert.ok(operation.operationId, `${service.slug} ${method.toUpperCase()} ${routePath} needs an operationId`);
          assert.ok(operation.tags?.length, `${service.slug} ${method.toUpperCase()} ${routePath} needs a tag`);
          assert.ok(operation.summary?.trim(), `${service.slug} ${method.toUpperCase()} ${routePath} needs a summary`);
          assert.ok(operation.description?.trim(), `${service.slug} ${method.toUpperCase()} ${routePath} needs a description`);
          assert.ok(Object.keys(operation.responses || {}).length, `${service.slug} ${method.toUpperCase()} ${routePath} needs responses`);

          const parameters = [...(pathItem.parameters || []), ...(operation.parameters || [])]
            .map((parameter) => {
              if (!parameter.$ref) return parameter;
              return spec.components?.parameters?.[parameter.$ref.split('/').at(-1)];
            })
            .filter(Boolean);
          for (const [, parameterName] of routePath.matchAll(/\{([^}]+)\}/g)) {
            assert.ok(
              parameters.some((parameter) => parameter.in === 'path' && parameter.name === parameterName),
              `${service.slug} ${method.toUpperCase()} ${routePath} needs a documented ${parameterName} path parameter`,
            );
          }
        }
      }
    }
  });

  it('normalizes server prefixes only at path boundaries', () => {
    assert.equal(toGatewayPath('/patient-auth/login', { swaggerServerUrl: '/api/v1' }), '/api/v1/patient-auth/login');
    assert.equal(toGatewayPath('/api/v1/patients', { swaggerServerUrl: '/api/v1' }), '/api/v1/patients');
    assert.equal(toGatewayPath('/api/v12/patients', { swaggerServerUrl: '/api/v1' }), '/api/v1/api/v12/patients');
  });

  for (const service of services) {
    const spec = serviceSpecs.get(service.slug);
    const operations = getOperations(spec);
    const exposed = operations.filter((operation) =>
      isExposedViaGateway(toGatewayPath(operation.path, service), service),
    );

    for (const prefix of service.routePrefixes) {
      it(`${service.slug} exposes implemented operations under ${prefix}`, () => {
        const matchingRoutes = implementedRoutes.filter((route) =>
          route.service === service.slug && (route.path === prefix || route.path.startsWith(`${prefix}/`)),
        );
        assert.ok(matchingRoutes.length > 0, `${prefix} has an implemented Express route`);
        assert.ok(exposed.some((operation) => operation.implementationStatus !== 'proposed'
          && (toGatewayPath(operation.path, service) === prefix
          || toGatewayPath(operation.path, service).startsWith(`${prefix}/`))), `${prefix} has a public OpenAPI operation`);
        assert.doesNotMatch(prefix, /\/(?:health|docs|internal)(?:\/|$)/i);
      });
    }

    for (const operation of exposed) {
      const gatewayPath = toGatewayPath(operation.path, service);
      if (operation.implementationStatus === 'proposed') {
        it(`${service.slug} ${operation.method.toUpperCase()} ${gatewayPath} is marked proposal-only`, () => {
          assert.equal(operation.implementationStatus, 'proposed');
        });
        continue;
      }
      it(`${service.slug} ${operation.method.toUpperCase()} ${gatewayPath} has an implemented Express route`, () => {
        assert.ok(implementedRoutes.some((route) =>
          route.service === service.slug && route.method === operation.method && route.path === gatewayPath),
        `No matching route declaration for ${operation.method.toUpperCase()} ${gatewayPath}`);
      });
    }
  }

  for (const route of implementedRoutes) {
    it(`${route.service} ${route.method.toUpperCase()} ${route.path} is documented and gateway-routed`, () => {
      const service = services.find((entry) => entry.slug === route.service);
      const gatewayPath = route.path;
      const specOperationExists = getOperations(serviceSpecs.get(route.service)).some((operation) =>
        operation.method === route.method && toGatewayPath(operation.path, service) === gatewayPath);
      assert.ok(specOperationExists, `OpenAPI is missing ${route.method.toUpperCase()} ${gatewayPath}`);
      assert.ok(isExposedViaGateway(gatewayPath, service), `${gatewayPath} is outside configured gateway prefixes`);
    });
  }

  it('publishes every service operation exactly once and excludes direct-only health, docs, and internal routes', async () => {
    const unified = await buildUnifiedGatewaySpec(gatewayOpenApi, services, async (service) => serviceSpecs.get(service.slug));
    const expected = new Set();
    for (const service of services) {
      for (const operation of getOperations(serviceSpecs.get(service.slug))) {
        const gatewayPath = toGatewayPath(operation.path, service);
        if (!isExposedViaGateway(gatewayPath, service) || operation.implementationStatus === 'proposed') continue;
        const key = `${operation.method} ${gatewayPath}`;
        assert.equal(expected.has(key), false, `Duplicate public OpenAPI operation ${key}`);
        expected.add(key);
        assert.ok(unified.paths[gatewayPath]?.[operation.method], `${key} appears in /docs/all.json`);
      }
    }

    const actual = Object.entries(unified.paths).flatMap(([routePath, pathItem]) =>
      Object.keys(pathItem)
        .filter((method) => HTTP_METHODS.has(method)
          && !(method === 'get' && ['/health', '/health/live', '/health/ready'].includes(routePath)))
        .map((method) => `${method} ${normalizePath(routePath)}`),
    );
    assert.equal(actual.length, expected.size);
    assert.deepEqual(new Set(actual), expected);
    assert.deepEqual(unified.servers, [{ url: '/', description: 'API Gateway' }]);
    assert.ok(unified.paths['/health/live']?.get);
    assert.ok(unified.paths['/health/ready']?.get);
    assert.equal(unified.paths['/docs/openapi.json'], undefined);
    assert.equal(unified.paths['/api/v1/internal/events'], undefined);
    console.log(`API contract coverage: ${implementedRoutes.length} implemented route operations; ${expected.size} unique public OpenAPI operations; ${services.length} service contracts.`);
  });
});
