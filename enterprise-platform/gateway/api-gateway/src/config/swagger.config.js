const fs = require('node:fs');
const path = require('node:path');

const servicesPath = path.join(__dirname, 'services.json');

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const reported = new Set();

/**
 * Why a registered service is left out of routing and of the published contract, or null when it is served:
 * - requireTargetEnv: only when its URL variable is set, so a stack that does not deploy it (docker-compose.prod.yml)
 *   neither advertises its operations nor proxies to a default localhost address;
 * - requireHttps: staff bearer tokens are forwarded only over https or to loopback, unless the deployment opts in to
 *   plain http on an isolated network through `allowHttpEnv`.
 */
function exclusionReason(service, env = process.env) {
  const configured = service.targetEnv ? env[service.targetEnv] : undefined;
  if (service.requireTargetEnv && !configured) return `${service.targetEnv} is not set`;
  if (service.requireHttps) {
    let url;
    try { url = new URL(configured || service.target); } catch { return 'its target URL is invalid'; }
    const allowHttp = service.allowHttpEnv && env[service.allowHttpEnv] === 'true';
    if (url.protocol !== 'https:' && !LOOPBACK_HOSTS.has(url.hostname) && !allowHttp) {
      return `it forwards staff tokens and its target (${url.origin}) is not https; serve it over https, or set ${service.allowHttpEnv}=true only on an isolated network`;
    }
  }
  return null;
}

function loadRegisteredServices(env = process.env) {
  if (!fs.existsSync(servicesPath)) {
    return [];
  }
  const raw = fs.readFileSync(servicesPath, 'utf8').trim();
  if (!raw) {
    return [];
  }
  return JSON.parse(raw).filter((service) => {
    const reason = exclusionReason(service, env);
    if (reason && !reported.has(service.slug)) {
      reported.add(service.slug);
      console.warn(`[api-gateway] ${service.slug} is not routed: ${reason}`);
    }
    return !reason;
  });
}

function getSwaggerConfig() {
  const services = loadRegisteredServices();
  return {
    explorer: true,
    swaggerOptions: {
      filter: true,
      persistAuthorization: true,
      tryItOutEnabled: true,
      urls: [
        { url: '/docs/all.json', name: 'All Modules (Unified)' },
        { url: '/docs/gateway.json', name: 'API Gateway' },
        ...services.map((service) => ({
          url: `/docs/${service.slug}.json`,
          name: service.module || service.name,
        })),
      ],
    },
  };
}

module.exports = {
  ...getSwaggerConfig(),
  loadRegisteredServices,
  exclusionReason,
  getSwaggerConfig,
};
