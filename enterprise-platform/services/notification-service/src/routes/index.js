const express = require('express');
const swaggerSpec = require('../config/swagger');
const notificationRoutes = require('./notification.routes');

const router = express.Router();

// Raw OpenAPI Spec endpoint consumed by API Gateway
router.get('/api-docs.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
});

router.get('/health', (req, res) => {
  res.json({ status: 'OK', service: 'notification-service' });
});

router.use('/api/v1/notifications', notificationRoutes);

module.exports = router;
