const fs = require('node:fs');
const path = require('node:path');
const YAML = require('yaml');

const configDir = __dirname;
const COMPONENT_SECTIONS = ['schemas', 'parameters', 'responses', 'requestBodies', 'headers', 'examples'];
const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'options', 'head']);

function resolveTarget(service) {
  return (service.targetEnv && process.env[service.targetEnv]) || service.target;
}

function normalizeSpecForGateway(spec, service) {
  return {
    ...spec,
    servers: [{ url: service.swaggerServerUrl || '/', description: 'API Gateway' }],
  };
}

async function loadRawSpec(service) {
  const target = resolveTarget(service);
  const openApiPath = service.openApiPath || '/docs/openapi.json';

  try {
    const response = await fetch(`${target}${openApiPath}`, {
      signal: AbortSignal.timeout(1500),
    });
    if (response.ok) {
      return await response.json();
    }
  } catch {
    // Fall back to local OpenAPI contract file if service is offline
  }

  if (service.openApiFile) {
    const resolvedPath = path.resolve(configDir, service.openApiFile);
    if (fs.existsSync(resolvedPath)) {
      return YAML.parse(fs.readFileSync(resolvedPath, 'utf8'));
    }
  }

  return null;
}

async function fetchOpenApiSpec(service) {
  const raw = await loadRawSpec(service);
  return raw ? normalizeSpecForGateway(raw, service) : null;
}

function rewriteRefs(node, prefix) {
  if (Array.isArray(node)) {
    return node.map((item) => rewriteRefs(item, prefix));
  }
  if (!node || typeof node !== 'object') {
    return node;
  }

  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === '$ref' && typeof value === 'string') {
      const match = /^#\/components\/([^/]+)\/(.+)$/.exec(value);
      if (match && COMPONENT_SECTIONS.includes(match[1])) {
        out[key] = `#/components/${match[1]}/${prefix}_${match[2]}`;
      } else {
        out[key] = value;
      }
    } else {
      out[key] = rewriteRefs(value, prefix);
    }
  }
  return out;
}

function toGatewayPath(rawPath, service) {
  const base = service.swaggerServerUrl && service.swaggerServerUrl !== '/'
    ? service.swaggerServerUrl.replace(/\/$/, '')
    : '';
  if (!base || rawPath === base || rawPath.startsWith(`${base}/`)) {
    return rawPath;
  }
  return `${base}${rawPath.startsWith('/') ? rawPath : `/${rawPath}`}`;
}

function isExposedViaGateway(gatewayPath, service) {
  const prefixes = Array.isArray(service.routePrefixes)
    ? service.routePrefixes
    : (service.routePrefix ? [service.routePrefix] : []);
  return prefixes.some((prefix) => gatewayPath === prefix || gatewayPath.startsWith(`${prefix}/`));
}

async function buildUnifiedGatewaySpec(gatewayOpenApi, services, loadSpec = loadRawSpec) {
  const merged = {
    openapi: '3.0.3',
    info: {
      title: 'ClinicCare API Gateway — All Modules',
      version: gatewayOpenApi.info?.version || '1.0.0',
      description: 'Unified OpenAPI specification routing all ClinicCare microservices through the API Gateway, grouped by module.',
    },
    servers: [{ url: '/', description: 'API Gateway' }],
    tags: [
      {
        name: 'API Gateway',
        description: 'Edge health and gateway endpoints',
      },
    ],
    paths: {},
    components: {
      securitySchemes: {},
    },
  };

  for (const [pathKey, pathItem] of Object.entries(gatewayOpenApi.paths || {})) {
    const taggedItem = {};
    for (const [method, operation] of Object.entries(pathItem)) {
      if (HTTP_METHODS.has(method)) {
        taggedItem[method] = { ...operation, tags: ['API Gateway'] };
      } else {
        taggedItem[method] = operation;
      }
    }
    merged.paths[pathKey] = taggedItem;
  }

  const loadedSpecs = await Promise.all(
    services.map(async (service) => ({ service, spec: await loadSpec(service) }))
  );

  for (const { service, spec } of loadedSpecs) {
    if (!spec) continue;
    const moduleTag = service.module || service.name;
    const componentPrefix = service.slug.replace(/[^a-zA-Z0-9]/g, '_');

    merged.tags.push({
      name: moduleTag,
      description: spec.info?.description || spec.info?.title || moduleTag,
    });

    if (spec.components?.securitySchemes) {
      Object.assign(merged.components.securitySchemes, spec.components.securitySchemes);
    }

    for (const section of COMPONENT_SECTIONS) {
      const entries = spec.components?.[section];
      if (!entries) continue;
      merged.components[section] = merged.components[section] || {};
      for (const [name, schemaDef] of Object.entries(entries)) {
        merged.components[section][`${componentPrefix}_${name}`] = rewriteRefs(schemaDef, componentPrefix);
      }
    }

    for (const [rawPath, pathItem] of Object.entries(spec.paths || {})) {
      const gatewayPath = toGatewayPath(rawPath, service);
      if (!isExposedViaGateway(gatewayPath, service)) continue;

      const rewrittenItem = rewriteRefs(pathItem, componentPrefix);
      const normalizedItem = {};
      for (const [key, value] of Object.entries(rewrittenItem)) {
        if (HTTP_METHODS.has(key) && value && typeof value === 'object') {
          if (value['x-implementation-status'] === 'proposed') continue;
          const op = { ...value, tags: [moduleTag] };
          if (!Object.hasOwn(op, 'security') && Array.isArray(spec.security)) {
            op.security = spec.security;
          }
          delete op.servers;
          normalizedItem[key] = op;
        } else if (key !== 'servers') {
          normalizedItem[key] = value;
        }
      }

      if (!Object.keys(normalizedItem).some((key) => HTTP_METHODS.has(key))) continue;

      merged.paths[gatewayPath] = {
        ...(merged.paths[gatewayPath] || {}),
        ...normalizedItem,
      };
    }
  }

  if (!merged.components.securitySchemes.bearerAuth) {
    merged.components.securitySchemes.bearerAuth = {
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    };
  }

  return merged;
}

module.exports = {
  resolveTarget,
  fetchOpenApiSpec,
  buildUnifiedGatewaySpec,
  toGatewayPath,
  isExposedViaGateway,
};
