const fs = require('node:fs');
const path = require('node:path');

const servicesPath = path.join(__dirname, 'services.json');

function loadRegisteredServices() {
  if (!fs.existsSync(servicesPath)) {
    return [];
  }
  const raw = fs.readFileSync(servicesPath, 'utf8').trim();
  if (!raw) {
    return [];
  }
  return JSON.parse(raw);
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
  getSwaggerConfig,
};
