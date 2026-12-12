const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const swaggerUi = require('swagger-ui-express');
const gatewayOpenApi = require('../config/gateway.openapi.json');
const { getSwaggerConfig, loadRegisteredServices } = require('../config/swagger.config');
const { resolveTarget, fetchOpenApiSpec, buildUnifiedGatewaySpec } = require('../config/openapi.aggregator');

const router = express.Router();

// Unified All-Modules OpenAPI JSON spec
router.get('/docs/all.json', async (_req, res) => {
  const unified = await buildUnifiedGatewaySpec(gatewayOpenApi, loadRegisteredServices());
  res.json(unified);
});

// Gateway OpenAPI JSON spec
router.get('/docs/gateway.json', (_req, res) => {
  res.json(gatewayOpenApi);
});

// Unified Swagger UI Portal
router.use('/api-docs', swaggerUi.serve, swaggerUi.setup(null, getSwaggerConfig()));

// Keep /health as a compatibility alias; live and ready probes describe the Gateway process only.
const gatewayHealth = (_req, res) => {
  res.json({ status: 'OK', service: 'api-gateway' });
};
router.get('/health', gatewayHealth);
router.get('/health/live', gatewayHealth);
router.get('/health/ready', gatewayHealth);

function registerServiceRoutes(targetRouter, services = loadRegisteredServices()) {
  for (const service of services) {
    const target = resolveTarget(service);
    const prefixes = Array.isArray(service.routePrefixes)
      ? service.routePrefixes
      : (service.routePrefix ? [service.routePrefix] : []);

    const handleProxyError = (_err, req, res) => {
      if (res.headersSent) return;
      res.status(503).json({
        status: 'error',
        service: 'api-gateway',
        message: `Upstream service '${service.slug}' is unavailable`,
        correlationId: req.headers['x-correlation-id'] || null,
      });
    };

    targetRouter.get(`/docs/${service.slug}.json`, async (req, res) => {
      const spec = await fetchOpenApiSpec(service);
      if (!spec) {
        return res.status(503).json({
          status: 'error',
          service: 'api-gateway',
          message: `OpenAPI specification for '${service.slug}' is unavailable`,
          correlationId: req.headers['x-correlation-id'] || null,
        });
      }
      return res.json(spec);
    });

    for (const prefix of prefixes) {
      const targetPrefix = (service.rewritePrefixFrom && service.rewritePrefixTo && prefix.startsWith(service.rewritePrefixFrom))
        ? `${service.rewritePrefixTo}${prefix.slice(service.rewritePrefixFrom.length)}`
        : prefix;

      targetRouter.use(
        prefix,
        createProxyMiddleware({
          target,
          changeOrigin: true,
          pathRewrite: (reqPath) => `${targetPrefix}${reqPath === '/' ? '' : reqPath}`,
          on: {
            error: handleProxyError,
            proxyReq: (proxyReq, req) => proxyReq.setHeader('X-Forwarded-For', req.ip),
          },
        })
      );
    }
  }
}

registerServiceRoutes(router);

router.registerServiceRoutes = registerServiceRoutes;

module.exports = router;
