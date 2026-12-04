FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY src ./src
COPY migrations ./migrations
COPY docs/openapi ./docs/openapi
USER node
EXPOSE 8008
CMD ["node", "src/server.js"]
