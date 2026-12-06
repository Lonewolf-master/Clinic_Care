FROM node:20-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY src ./src
COPY openapi ./openapi
COPY migrations ./migrations
USER node
EXPOSE 3007
CMD ["npm", "start"]
