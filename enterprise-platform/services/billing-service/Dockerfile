FROM node:20-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

COPY src ./src
COPY openapi ./openapi

USER node
EXPOSE 3006
CMD ["npm", "start"]
