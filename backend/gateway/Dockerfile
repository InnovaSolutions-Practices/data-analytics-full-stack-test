
FROM node:22-alpine

WORKDIR /app

COPY backend/package*.json ./

RUN npm ci --omit=dev

COPY backend/gateway ./gateway

EXPOSE 8000

CMD ["node", "gateway/server.js"]
