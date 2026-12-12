FROM node:22-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package*.json ./
COPY gateway/api-gateway/package.json ./gateway/api-gateway/
COPY shared/events-schema/package.json ./shared/events-schema/
COPY shared/logger/package.json ./shared/logger/
RUN npm ci --workspace=gateway/api-gateway --omit=dev && npm cache clean --force

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8000

# Patch OS packages, and drop the package managers bundled in the Node image (npm, npx, corepack,
# yarn): the gateway never uses them at runtime, and their dependencies carry HIGH/CRITICAL CVEs
# that fail the Trivy image scan.
RUN apk upgrade --no-cache   && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-*     /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg   && addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=deps --chown=appuser:appgroup /app/node_modules ./node_modules
COPY --chown=appuser:appgroup package.json ./
COPY --chown=appuser:appgroup gateway/api-gateway/package.json ./gateway/api-gateway/
COPY --chown=appuser:appgroup gateway/api-gateway/src ./gateway/api-gateway/src
COPY --chown=appuser:appgroup services/appointment-service/openapi/openapi.yaml ./services/appointment-service/openapi/openapi.yaml
COPY --chown=appuser:appgroup services/laboratory-service/openapi/openapi.yaml ./services/laboratory-service/openapi/openapi.yaml
COPY --chown=appuser:appgroup services/PatientService/openapi/openapi.yaml ./services/PatientService/openapi/openapi.yaml
COPY --chown=appuser:appgroup services/maternity-service/docs/openapi/openapi.yaml ./services/maternity-service/docs/openapi/openapi.yaml
COPY --chown=appuser:appgroup services/clinical-service/openapi/openapi.yaml ./services/clinical-service/openapi/openapi.yaml
COPY --chown=appuser:appgroup services/pharmacy-service/openapi/openapi.yaml ./services/pharmacy-service/openapi/openapi.yaml
COPY --chown=appuser:appgroup services/reporting-service/openapi/openapi.yaml ./services/reporting-service/openapi/openapi.yaml
COPY --chown=appuser:appgroup shared ./shared

WORKDIR /app/gateway/api-gateway

USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8000/health || exit 1

CMD ["node", "src/server.js"]
