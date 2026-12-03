FROM node:22-alpine

WORKDIR /app

COPY package*.json ./

RUN npm ci --omit=dev

COPY gateway ./gateway

EXPOSE 8000

CMD ["node", "gateway/server.js"]