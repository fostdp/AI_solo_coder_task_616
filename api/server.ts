/**
 * local server entry file, for local development
 */
import app from './app.js';
import { initDatabase, forceSave } from './db.js';

/**
 * start server with port
 */
const PORT = process.env.PORT || 3001;
const HOST = process.env.HOST || '0.0.0.0';
const NODE_ENV = process.env.NODE_ENV || 'development';

const server = app.listen(PORT, () => {
  console.log(`[${NODE_ENV}] Server ready on ${HOST}:${PORT}`);
});

/**
 * Graceful shutdown handler
 */
function gracefulShutdown(signal: string) {
  console.log(`${signal} signal received, shutting down gracefully`);
  
  server.close(() => {
    console.log('Server closed');
    forceSave();
    process.exit(0);
  });

  setTimeout(() => {
    console.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  forceSave();
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  forceSave();
  process.exit(1);
});

export default app;
