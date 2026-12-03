
FROM node:22-alpine

WORKDIR /app

COPY package*.json ./

RUN npm ci --omit=dev

COPY services ./services
COPY read-service ./read-service

EXPOSE 8001

CMD ["node", "read-service/server.js"]
