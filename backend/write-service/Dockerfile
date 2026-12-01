FROM node:22-alpine

WORKDIR /app

COPY write-service/package*.json ./
RUN npm install

COPY services ./services
COPY write-service ./write-service

EXPOSE 8002

CMD ["node", "write-service/server.js"]
