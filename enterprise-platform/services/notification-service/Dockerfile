FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --production
COPY --chown=node:node . .
USER node
EXPOSE 3008
CMD ["npm", "start"]
