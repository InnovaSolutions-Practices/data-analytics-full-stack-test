
FROM node:22-alpine

WORKDIR /app

COPY package*.json ./

RUN npm ci --omit=dev

COPY services ./services
COPY write-service ./write-service

EXPOSE 8002

CMD ["node", "write-service/server.js"]
