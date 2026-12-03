
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

import env from './config/env.js';
import applicationState from './config/applicationState.js';

import proxyWithUserContext from './middlewares/proxyWithUserContext.js';
import requestLogger from './middlewares/requestLogger.js';
import { apiRateLimiter } from './middlewares/rateLimiters.js';

const app = express();

if (env.TRUST_PROXY) {
  app.set('trust proxy', 1);
}

// Request ID and logging
app.use(requestLogger);

// Security headers
app.use(helmet());

// CORS
app.use(cors({
  origin: env.FRONTEND_ORIGIN === '*'
    ? true
    : env.FRONTEND_ORIGIN,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Request-Id'
  ],
  exposedHeaders: ['X-Request-Id', 'RateLimit'],
  credentials: false
}));

// Rate limiting
app.use(apiRateLimiter);

// Health check
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    service: 'gateway',
    status: 'healthy',
    requestId: req.id
  });
});

// Readiness check
app.get('/ready', (req, res) => {
  if (!applicationState.isReady()) {
    return res.status(503).json({
      success: false,
      service: 'gateway',
      status: 'not-ready',
      requestId: req.id
    });
  }

  return res.status(200).json({
    success: true,
    service: 'gateway',
    status: 'ready',
    requestId: req.id
  });
});

// ROUTING TABLE
app.use(
  '/read',
  proxyWithUserContext(env.READ_SERVICE_URL)
);

app.use(
  '/write',
  proxyWithUserContext(env.WRITE_SERVICE_URL)
);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Gateway route not found.',
    code: 'ROUTE_NOT_FOUND',
    requestId: req.id
  });
});

// Central error handler
app.use((error, req, res, next) => {
  req.log.error(
    { err: error, requestId: req.id },
    'Gateway request failed'
  );

  if (res.headersSent) {
    return next(error);
  }

  res.status(error.statusCode || 500).json({
    success: false,
    message: env.NODE_ENV === 'production'
      ? 'Internal gateway error.'
      : error.message || 'Internal gateway error.',
    code: error.code || 'INTERNAL_ERROR',
    requestId: req.id
  });
});

export default app;
