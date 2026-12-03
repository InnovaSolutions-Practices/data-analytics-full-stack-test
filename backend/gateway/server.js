
import app from './app.js';
import env from './config/env.js';
import logger from './config/logger.js';
import applicationState from './config/applicationState.js';

const server = app.listen(env.PORT, '0.0.0.0', () => {
  logger.info(
    {
      port: env.PORT,
      service: 'gateway'
    },
    'Gateway server started'
  );
});

let shuttingDown = false;

function gracefulShutdown(signal) {
  if (shuttingDown) return;

  shuttingDown = true;

  logger.info({ signal }, 'Gateway shutdown started');

  // Mark Gateway as not ready.
  applicationState.markNotReady();

  // Stop accepting new requests.
  server.close((error) => {
    if (error) {
      logger.error({ err: error }, 'Gateway shutdown failed');
      process.exit(1);
    }

    logger.info('Gateway server closed');
    process.exit(0);
  });

  // Force shutdown if requests do not finish in time.
  setTimeout(() => {
    logger.error('Gateway shutdown timed out');
    process.exit(1);
  }, env.SHUTDOWN_TIMEOUT_MS).unref();
}

// Handle shutdown signals.
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle unexpected errors.
process.on('uncaughtException', (error) => {
  logger.fatal({ err: error }, 'Uncaught exception');
  gracefulShutdown('uncaughtException');
});

process.on('unhandledRejection', (error) => {
  logger.error({ err: error }, 'Unhandled promise rejection');
  gracefulShutdown('unhandledRejection');
});
