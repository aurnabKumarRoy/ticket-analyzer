'use strict';

const net = require('net');
const config = require('./config');
const buildApp = require('./app');
const logger = require('./utils/logger');

const app = buildApp();

let server;
let currentPort = config.port;
const MAX_PORT_ATTEMPTS = 20;

function tryListen(port) {
  return new Promise((resolve, reject) => {
    const tester = net.createServer()
      .once('error', (err) => reject(err))
      .once('listening', () => tester.close(() => resolve(port)))
      .listen(port, '0.0.0.0');
  });
}

async function startServer(startPort) {
  let port = startPort;
  for (let i = 0; i < MAX_PORT_ATTEMPTS; i++) {
    try {
      await tryListen(port);
      break;
    } catch (err) {
      if (err.code === 'EADDRINUSE') {
        logger.warn(`Port ${port} in use, trying ${port + 1}`);
        port += 1;
        if (i === MAX_PORT_ATTEMPTS - 1) {
          throw new Error(`No free port found between ${startPort} and ${port}`);
        }
      } else {
        throw err;
      }
    }
  }
  currentPort = port;
  server = app.listen(port, () => {
    logger.info(`Complaint Investigator API listening`, {
      port,
      env: config.env,
      llm_configured: Boolean(config.llm.apiKey)
    });
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      logger.error(`Port ${currentPort} became unavailable after binding`);
    } else {
      logger.error('Server error', { message: err.message });
    }
  });
}

startServer(config.port).catch((err) => {
  logger.error('Failed to start server', { message: err.message });
  process.exit(1);
});

const shutdown = (signal) => () => {
  logger.info(`Received ${signal}, shutting down gracefully`);
  if (!server) {
    process.exit(0);
    return;
  }
  server.close((err) => {
    if (err) {
      logger.error('Error during shutdown', { message: err.message });
      process.exit(1);
    }
    process.exit(0);
  });
  // Hard exit fallback
  setTimeout(() => process.exit(1), 10_000).unref();
};

process.on('SIGTERM', shutdown('SIGTERM'));
process.on('SIGINT', shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', { reason: reason && reason.message });
});
process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception', { message: err.message });
  process.exit(1);
});