const express = require('express');
const swaggerUi = require('swagger-ui-express');
const swaggerConfig = require('../config/swagger.config');

const router = express.Router();

// Unified Swagger UI Portal
router.use('/api-docs', swaggerUi.serve, swaggerUi.setup(null, swaggerConfig));

// Gateway Health Check
router.get('/health', (req, res) => {
  res.json({ status: 'OK', service: 'api-gateway' });
});

// Mount microservice proxy routes below:
// Example:
// const { createProxyMiddleware } = require('http-proxy-middleware');
// router.use('/docs/order-service.json', createProxyMiddleware({ target: 'http://localhost:3001', pathRewrite: { '^/docs/order-service.json': '/api-docs.json' }, changeOrigin: true }));
// router.use('/api/v1/orders', createProxyMiddleware({ target: 'http://localhost:3001', changeOrigin: true }));

module.exports = router;
