#!/usr/bin/env bash
set -e

SERVICE_NAME=$1
SERVICE_PORT=${2:-3001}
TODAY=$(date +%Y-%m-%d)

if [ -z "$SERVICE_NAME" ]; then
  echo "❌ Please provide a service name."
  echo "Usage: npm run create:service <service-name> [port]"
  exit 1
fi

# Resolve platform root directory whether invoked from root or scripts/
if [ -d "services" ]; then
  ROOT_DIR="."
elif [ -d "../services" ]; then
  ROOT_DIR=".."
else
  echo "❌ Could not locate 'services/' directory. Run this inside enterprise-platform/."
  exit 1
fi

SERVICE_DIR="$ROOT_DIR/services/$SERVICE_NAME"

if [ -d "$SERVICE_DIR" ]; then
  echo "❌ Service '$SERVICE_NAME' already exists at $SERVICE_DIR"
  exit 1
fi

# Derive base name, plural resource path, and PascalCase name
BASE_NAME="${SERVICE_NAME%-service}"
if [[ "$BASE_NAME" =~ [^aeiou]y$ ]]; then
  PLURAL_NAME="${BASE_NAME%y}ies"
else
  PLURAL_NAME="${BASE_NAME}s"
fi
PASCAL_NAME="$(tr '[:lower:]' '[:upper:]' <<< ${BASE_NAME:0:1})${BASE_NAME:1}"
SERVICE_ENV_KEY="$(tr '[:lower:]-' '[:upper:]_' <<< "$SERVICE_NAME")_URL"

echo "🛠️  Generating Express MVC Microservice: $SERVICE_NAME (Port $SERVICE_PORT)..."

# Create consistent MVC + Swagger + Events directory layout
mkdir -p "$SERVICE_DIR"/{src/{config,controllers,models,views,services,events/{publishers,subscribers},routes,docs,middlewares,utils},tests/unit}

# 1. Root Service Files
cat <<EOF > "$SERVICE_DIR/package.json"
{
  "name": "$SERVICE_NAME",
  "version": "1.0.0",
  "main": "src/server.js",
  "scripts": {
    "start": "node src/server.js",
    "dev": "nodemon src/server.js",
    "test": "node --test tests/**/*.test.js"
  },
  "dependencies": {
    "cors": "^2.8.5",
    "dotenv": "^16.4.5",
    "express": "^4.19.2",
    "helmet": "^7.1.0",
    "swagger-jsdoc": "^6.2.8"
  },
  "devDependencies": {
    "nodemon": "^3.1.0"
  }
}
EOF

cat <<EOF > "$SERVICE_DIR/.env.example"
PORT=$SERVICE_PORT
NODE_ENV=development
SERVICE_NAME=$SERVICE_NAME
EOF

cat <<EOF > "$SERVICE_DIR/CHANGELOG.md"
# Changelog - $SERVICE_NAME

All notable changes to **$SERVICE_NAME** will be documented in this file.

## - $TODAY
### Added
- Initialized $SERVICE_NAME using standard Express MVC + OpenAPI architecture.
- Added health check and sample $BASE_NAME CRUD endpoints.
- Exposed raw OpenAPI specification at \`GET /api-docs.json\`.
EOF

cat <<EOF > "$SERVICE_DIR/Dockerfile"
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY . .
EXPOSE $SERVICE_PORT
CMD ["npm", "start"]
EOF

# 2. Config (Swagger JSDoc Compiler - No UI)
cat <<EOF > "$SERVICE_DIR/src/config/swagger.js"
const swaggerJsdoc = require('swagger-jsdoc');
const path = require('path');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: '$PASCAL_NAME Service API',
      version: '1.0.0',
      description: 'API documentation for $SERVICE_NAME (served via API Gateway)',
    },
    servers: [
      {
        url: 'http://localhost:8000',
        description: 'API Gateway',
      },
    ],
  },
  apis: [path.join(__dirname, '../docs/*.yaml')],
};

module.exports = swaggerJsdoc(options);
EOF

# 3. OpenAPI YAML Docs
cat <<EOF > "$SERVICE_DIR/src/docs/$BASE_NAME.docs.yaml"
paths:
  /health:
    get:
      summary: $PASCAL_NAME service health check
      tags: [$PASCAL_NAME]
      responses:
        '200':
          description: Service is healthy
  /api/v1/$PLURAL_NAME:
    get:
      summary: Get all $PLURAL_NAME
      tags: [$PASCAL_NAME]
      responses:
        '200':
          description: List of $PLURAL_NAME retrieved successfully
    post:
      summary: Create a new $BASE_NAME
      tags: [$PASCAL_NAME]
      requestBody:
        required: true
        content:
          application/json:
            schema:
              \$ref: '#/components/schemas/Create${PASCAL_NAME}Input'
      responses:
        '201':
          description: $PASCAL_NAME created successfully

components:
  schemas:
    Create${PASCAL_NAME}Input:
      type: object
      required:
        - name
      properties:
        name:
          type: string
          example: Sample $PASCAL_NAME
EOF

# 4. Model (M)
cat <<EOF > "$SERVICE_DIR/src/models/$BASE_NAME.model.js"
// Replace with Neon PostgreSQL / repository queries
const inMemoryStore = [];

class ${PASCAL_NAME}Model {
  static async findAll() {
    return inMemoryStore;
  }

  static async create(data) {
    const record = { id: Date.now().toString(), ...data, createdAt: new Date() };
    inMemoryStore.push(record);
    return record;
  }
}

module.exports = ${PASCAL_NAME}Model;
EOF

# 5. View (V - JSON Response Serializers)
cat <<EOF > "$SERVICE_DIR/src/views/$BASE_NAME.view.js"
class ${PASCAL_NAME}View {
  static formatOne(item) {
    return {
      id: item.id,
      name: item.name,
      createdAt: item.createdAt,
    };
  }

  static formatMany(items) {
    return {
      count: items.length,
      data: items.map((item) => this.formatOne(item)),
    };
  }
}

module.exports = ${PASCAL_NAME}View;
EOF

# 6. Service Layer (Business Logic)
cat <<EOF > "$SERVICE_DIR/src/services/$BASE_NAME.service.js"
const ${PASCAL_NAME}Model = require('../models/$BASE_NAME.model');
const ${BASE_NAME}Publisher = require('../events/publishers/$BASE_NAME.publisher');

class ${PASCAL_NAME}Service {
  static async getAll() {
    return await ${PASCAL_NAME}Model.findAll();
  }

  static async create(payload, correlationId) {
    const created = await ${PASCAL_NAME}Model.create(payload);
    await ${BASE_NAME}Publisher.publishCreated(created, correlationId);
    return created;
  }
}

module.exports = ${PASCAL_NAME}Service;
EOF

# 7. Controller (C)
cat <<EOF > "$SERVICE_DIR/src/controllers/$BASE_NAME.controller.js"
const ${PASCAL_NAME}Service = require('../services/$BASE_NAME.service');
const ${PASCAL_NAME}View = require('../views/$BASE_NAME.view');
const asyncHandler = require('../utils/asyncHandler');

exports.getAll = asyncHandler(async (_req, res) => {
  const items = await ${PASCAL_NAME}Service.getAll();
  res.status(200).json(${PASCAL_NAME}View.formatMany(items));
});

exports.create = asyncHandler(async (req, res) => {
  const correlationId = req.headers['x-correlation-id'];
  const created = await ${PASCAL_NAME}Service.create(req.body, correlationId);
  res.status(201).json(${PASCAL_NAME}View.formatOne(created));
});
EOF

# 8. Events (Publishers & Subscribers)
cat <<EOF > "$SERVICE_DIR/src/events/publishers/$BASE_NAME.publisher.js"
exports.publishCreated = async (payload, correlationId) => {
  console.log(\`[EVENT: $BASE_NAME.created] CorrelationID: \${correlationId}\`, payload);
};
EOF

cat <<EOF > "$SERVICE_DIR/src/events/subscribers/$BASE_NAME.subscriber.js"
exports.initSubscribers = async () => {
  console.log('📡 Event subscribers initialized for $SERVICE_NAME');
};
EOF

# 9. Middlewares & Utils
cat <<EOF > "$SERVICE_DIR/src/utils/asyncHandler.js"
module.exports = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};
EOF

cat <<EOF > "$SERVICE_DIR/src/middlewares/error.middleware.js"
module.exports = (err, req, res, _next) => {
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    status: 'error',
    service: '$SERVICE_NAME',
    message: err.message || 'Internal Server Error',
    correlationId: req.headers['x-correlation-id'] || null,
  });
};
EOF

# 10. Routes (Includes /api-docs.json for API Gateway)
cat <<EOF > "$SERVICE_DIR/src/routes/$BASE_NAME.routes.js"
const express = require('express');
const controller = require('../controllers/$BASE_NAME.controller');

const router = express.Router();

router.get('/', controller.getAll);
router.post('/', controller.create);

module.exports = router;
EOF

cat <<EOF > "$SERVICE_DIR/src/routes/index.js"
const express = require('express');
const swaggerSpec = require('../config/swagger');
const ${BASE_NAME}Routes = require('./$BASE_NAME.routes');

const router = express.Router();

// Raw OpenAPI Spec endpoint consumed by API Gateway
router.get('/api-docs.json', (_req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
});

router.get('/health', (_req, res) => {
  res.json({ status: 'OK', service: '$SERVICE_NAME' });
});

router.use('/api/v1/$PLURAL_NAME', ${BASE_NAME}Routes);

module.exports = router;
EOF

# 11. App & Server Entrypoints
cat <<EOF > "$SERVICE_DIR/src/app.js"
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const routes = require('./routes');
const errorMiddleware = require('./middlewares/error.middleware');

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());

app.use('/', routes);
app.use(errorMiddleware);

module.exports = app;
EOF

cat <<EOF > "$SERVICE_DIR/src/server.js"
require('dotenv').config();
const app = require('./app');
const { initSubscribers } = require('./events/subscribers/$BASE_NAME.subscriber');

const PORT = process.env.PORT || $SERVICE_PORT;

app.listen(PORT, async () => {
  await initSubscribers();
  console.log(\`🚀 $SERVICE_NAME running on port \${PORT}\`);
});
EOF

# 12. Starter Unit Test
cat <<EOF > "$SERVICE_DIR/tests/unit/health.test.js"
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../../src/app');

describe('$SERVICE_NAME unit tests', () => {
  let server;
  let baseUrl;

  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = \`http://127.0.0.1:\${server.address().port}\`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('GET /health returns OK and GET /api-docs.json returns OpenAPI spec', async () => {
    const healthRes = await fetch(\`\${baseUrl}/health\`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), { status: 'OK', service: '$SERVICE_NAME' });

    const specRes = await fetch(\`\${baseUrl}/api-docs.json\`);
    assert.equal(specRes.status, 200);
    const spec = await specRes.json();
    assert.equal(spec.openapi, '3.0.0');
  });
});
EOF

# 13. Auto-register service in gateway/api-gateway/src/config/services.json
REGISTRY_FILE="$ROOT_DIR/gateway/api-gateway/src/config/services.json"
if [ -f "$REGISTRY_FILE" ]; then
  node -e '
    const fs = require("node:fs");
    const file = process.argv[1];
    const entry = {
      name: process.argv[2] + " Service",
      module: process.argv[2] + " Service",
      slug: process.argv[3],
      target: "http://localhost:" + process.argv[5],
      targetEnv: process.argv[6],
      openApiPath: "/api-docs.json",
      swaggerServerUrl: "/",
      routePrefixes: ["/api/v1/" + process.argv[4]]
    };
    const list = JSON.parse(fs.readFileSync(file, "utf8") || "[]");
    if (!list.some((item) => item.slug === entry.slug)) {
      list.push(entry);
      fs.writeFileSync(file, JSON.stringify(list, null, 2) + "\n");
    }
  ' "$REGISTRY_FILE" "$PASCAL_NAME" "$SERVICE_NAME" "$PLURAL_NAME" "$SERVICE_PORT" "$SERVICE_ENV_KEY"
fi

echo "✅ $SERVICE_NAME created successfully at $SERVICE_DIR and registered in API Gateway!"
echo "👉 Run 'npm install' (if needed) then 'npm run dev' from enterprise-platform/ to start all services concurrently."
