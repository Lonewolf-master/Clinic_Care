FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --ignore-scripts
COPY --chown=node:node src ./src
COPY --chown=node:node migrations ./migrations
COPY --chown=node:node openapi ./openapi
COPY --chown=node:node scripts ./scripts
COPY --chown=node:node public ./public
ENV NODE_ENV=production
EXPOSE 8002
USER node
CMD ["node", "src/server.js"]
