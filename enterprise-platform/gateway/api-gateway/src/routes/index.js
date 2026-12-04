const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const swaggerUi = require('swagger-ui-express');
const swaggerConfig = require('../config/swagger.config');

const router = express.Router();

// Unified Swagger UI Portal
router.use('/api-docs', swaggerUi.serve, swaggerUi.setup(null, swaggerConfig));

// Gateway Health Check
router.get('/health', (req, res) => {
  res.json({ status: 'OK', service: 'api-gateway' });
});

// --- appointment-service (M2 Appointment & Queue) ---
// Public paths are /api/v1/...; the service mounts its routes at /api, so the
// version segment is stripped when forwarding. Mounted without a path so
// http-proxy-middleware sees the full URL (v3 strips Express mount paths).
const APPOINTMENT_SVC_URL = process.env.APPOINTMENT_SVC_URL || 'http://localhost:3001';
router.use(
  createProxyMiddleware({
    target: APPOINTMENT_SVC_URL,
    pathFilter: ['/api/v1/appointments', '/api/v1/queue', '/api/v1/schedule-config'],
    pathRewrite: { '^/api/v1/': '/api/' },
    changeOrigin: true,
  })
);

// --- identity-service (M9 Identity, Access Management and Audit) ---
// The service already serves /api/v1/..., so paths are forwarded unchanged.
// /api/v1/internal/* is deliberately NOT routed: it is service-to-service only.
const IDENTITY_SVC_URL = process.env.IDENTITY_SVC_URL || 'http://localhost:3002';
router.use(
  createProxyMiddleware({
    target: IDENTITY_SVC_URL,
    pathFilter: ['/api/v1/auth', '/api/v1/users', '/api/v1/audit-logs'],
    changeOrigin: true,
  })
);

// --- pharmacy-service (M5 Pharmacy & Inventory) ---
// Serves /api/v1/... itself, so paths are forwarded unchanged. /api/v1/internal/* is not routed.
const PHARMACY_SVC_URL = process.env.PHARMACY_SVC_URL || 'http://localhost:3005';
router.use(
  createProxyMiddleware({
    target: PHARMACY_SVC_URL,
    pathFilter: ['/api/v1/drugs', '/api/v1/inventory', '/api/v1/prescriptions'],
    changeOrigin: true,
  })
);

// Mount further microservice proxy routes below:
// Example:
// const { createProxyMiddleware } = require('http-proxy-middleware');
// router.use('/docs/order-service.json', createProxyMiddleware({ target: 'http://localhost:3001', pathRewrite: { '^/docs/order-service.json': '/api-docs.json' }, changeOrigin: true }));
// router.use('/api/v1/orders', createProxyMiddleware({ target: 'http://localhost:3001', changeOrigin: true }));

module.exports = router;
