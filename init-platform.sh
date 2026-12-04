#!/usr/bin/env bash
set -e

ROOT_DIR="enterprise-platform"
TODAY=$(date +%Y-%m-%d)

if [ -d "$ROOT_DIR" ]; then
  echo "❌ Directory '$ROOT_DIR' already exists. Remove or rename it first."
  exit 1
fi

echo "🚀 Initializing $ROOT_DIR..."

# Create core folder structure
mkdir -p "$ROOT_DIR"/{gateway/api-gateway/src/{config,middlewares,routes},services,shared/{logger,events-schema},platform/{kubernetes,observability},scripts}

# 1. Root Files
cat <<EOF > "$ROOT_DIR/package.json"
{
  "name": "enterprise-platform",
  "version": "1.0.0",
  "private": true,
  "workspaces": [
    "gateway/*",
    "services/*",
    "shared/*"
  ],
  "scripts": {
    "create:service": "bash scripts/create-service.sh",
    "dev:gateway": "npm --workspace=gateway/api-gateway run dev"
  }
}
EOF

cat <<EOF > "$ROOT_DIR/CHANGELOG.md"
# Changelog

All notable platform-wide changes and infrastructure updates will be documented in this file.

## - $TODAY
### Added
- Initialized enterprise-platform monorepo structure.
- Added API Gateway with unified Swagger UI support.
- Added shared logger and event-schema workspaces.
EOF

cat <<EOF > "$ROOT_DIR/.gitignore"
node_modules/
.env
.DS_Store
dist/
coverage/
*.log
EOF

cat <<EOF > "$ROOT_DIR/docker-compose.yml"
version: '3.9'

services:
  api-gateway:
    build: ./gateway/api-gateway
    ports:
      - "8000:8000"
    environment:
      - PORT=8000
      - NODE_ENV=development
    networks:
      - enterprise-net

networks:
  enterprise-net:
    driver: bridge
EOF

cat <<EOF > "$ROOT_DIR/README.md"
# Enterprise Platform (Node.js + Express MVC Microservices)

## Quick Start
1. Run \`npm install\` at the root.
2. Create a new microservice: \`bash scripts/create-service.sh <service-name> <port>\`
   Example: \`bash scripts/create-service.sh order-service 3001\`
3. Start the API Gateway: \`npm run dev:gateway\`
4. Open unified Swagger UI at: \`http://localhost:8000/api-docs\`
EOF

touch "$ROOT_DIR/services/.gitkeep"
touch "$ROOT_DIR/platform/kubernetes/.gitkeep"
touch "$ROOT_DIR/platform/observability/.gitkeep"

# 2. Shared Workspaces
cat <<EOF > "$ROOT_DIR/shared/logger/package.json"
{
  "name": "@enterprise/logger",
  "version": "1.0.0",
  "main": "index.js"
}
EOF

cat <<EOF > "$ROOT_DIR/shared/logger/index.js"
const log = (level, service, message, meta = {}) => {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    service,
    message,
    ...meta
  }));
};

module.exports = {
  info: (service, msg, meta) => log('INFO', service, msg, meta),
  error: (service, msg, meta) => log('ERROR', service, msg, meta),
  warn: (service, msg, meta) => log('WARN', service, msg, meta),
};
EOF

cat <<EOF > "$ROOT_DIR/shared/logger/CHANGELOG.md"
# Changelog - @enterprise/logger
## - $TODAY
### Added
- Structured JSON logger with correlation ID support.
EOF

cat <<EOF > "$ROOT_DIR/shared/events-schema/package.json"
{
  "name": "@enterprise/events-schema",
  "version": "1.0.0",
  "main": "index.js"
}
EOF

cat <<EOF > "$ROOT_DIR/shared/events-schema/index.js"
module.exports = {
  EVENTS: {
    // Register cross-service event names here
  }
};
EOF

cat <<EOF > "$ROOT_DIR/shared/events-schema/CHANGELOG.md"
# Changelog - @enterprise/events-schema
## - $TODAY
### Added
- Initialized shared event contracts package.
EOF

# 3. API Gateway (with Unified Swagger UI)
cat <<EOF > "$ROOT_DIR/gateway/api-gateway/package.json"
{
  "name": "api-gateway",
  "version": "1.0.0",
  "main": "src/server.js",
  "scripts": {
    "start": "node src/server.js",
    "dev": "nodemon src/server.js"
  },
  "dependencies": {
    "cors": "^2.8.5",
    "dotenv": "^16.4.5",
    "express": "^4.19.2",
    "helmet": "^7.1.0",
    "http-proxy-middleware": "^3.0.0",
    "swagger-ui-express": "^5.0.1",
    "uuid": "^9.0.1"
  },
  "devDependencies": {
    "nodemon": "^3.1.0"
  }
}
EOF

cat <<EOF > "$ROOT_DIR/gateway/api-gateway/.env.example"
PORT=8000
NODE_ENV=development
EOF

cat <<EOF > "$ROOT_DIR/gateway/api-gateway/CHANGELOG.md"
# Changelog - api-gateway
## - $TODAY
### Added
- Express API Gateway with correlation ID injection and unified Swagger UI at /api-docs.
EOF

cat <<EOF > "$ROOT_DIR/gateway/api-gateway/Dockerfile"
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --production
COPY . .
EXPOSE 8000
CMD ["npm", "start"]
EOF

cat <<EOF > "$ROOT_DIR/gateway/api-gateway/src/config/swagger.config.js"
module.exports = {
  explorer: true,
  swaggerOptions: {
    urls: [
      // Add new services here when created via create-service.sh:
      // { url: '/docs/order-service.json', name: 'Order Service' },
    ],
  },
};
EOF

cat <<EOF > "$ROOT_DIR/gateway/api-gateway/src/middlewares/correlation.middleware.js"
const { v4: uuidv4 } = require('uuid');

module.exports = (req, res, next) => {
  const correlationId = req.headers['x-correlation-id'] || uuidv4();
  req.headers['x-correlation-id'] = correlationId;
  res.setHeader('x-correlation-id', correlationId);
  next();
};
EOF

cat <<EOF > "$ROOT_DIR/gateway/api-gateway/src/routes/index.js"
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const { createProxyMiddleware } = require('http-proxy-middleware');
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
// router.use('/docs/order-service.json', createProxyMiddleware({ target: 'http://localhost:3001', pathRewrite: { '^/docs/order-service.json': '/api-docs.json' }, changeOrigin: true }));
// router.use('/api/v1/orders', createProxyMiddleware({ target: 'http://localhost:3001', changeOrigin: true }));

module.exports = router;
EOF

cat <<EOF > "$ROOT_DIR/gateway/api-gateway/src/app.js"
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const correlationMiddleware = require('./middlewares/correlation.middleware');
const routes = require('./routes');

const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(correlationMiddleware);
app.use('/', routes);

module.exports = app;
EOF

cat <<EOF > "$ROOT_DIR/gateway/api-gateway/src/server.js"
require('dotenv').config();
const app = require('./app');

const PORT = process.env.PORT || 8000;

app.listen(PORT, () => {
  console.log(\`🌐 API Gateway running on http://localhost:\${PORT}\`);
  console.log(\`📚 Unified Swagger UI available at http://localhost:\${PORT}/api-docs\`);
});
EOF

echo "✅ $ROOT_DIR created successfully!"
echo "👉 Next: Place create-service.sh inside $ROOT_DIR/scripts/ and run: chmod +x $ROOT_DIR/scripts/create-service.sh"
