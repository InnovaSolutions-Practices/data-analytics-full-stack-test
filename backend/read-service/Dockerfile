FROM node:22-alpine

WORKDIR /app

COPY read-service/package*.json ./
RUN npm install

COPY services ./services
COPY read-service ./read-service

EXPOSE 8001

CMD ["node", "read-service/server.js"]
