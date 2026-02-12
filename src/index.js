import 'dotenv/config';

import createApp from './app.js';
import { connectAll, disconnectAll, getConnectionStats } from './config/mongodbClusters.js';

// Conditionally load workers based on environment
const ENABLE_WORKERS = process.env.ENABLE_WORKERS !== 'false';
if (ENABLE_WORKERS) {
  try {
    await import('./workers/emailWorker.js');
    await import('./workers/codeExecutionWorker.js');
  } catch (err) {
    console.warn('Workers not loaded:', err.message);
  }
}

const app = createApp();
const PORT = parseInt(process.env.PORT || '3001', 10);

let server;

const startServer = async () => {
  try {
    // Connect to all MongoDB clusters
    const results = await connectAll();
    console.log('MongoDB cluster connection results:', results);
    console.log('Connection stats:', getConnectionStats());

    server = app.listen(PORT, () => {
      console.log(`Server running on port ${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
      console.log(`Frontend URL: ${process.env.FRONTEND_URL}`);
      console.log(`Workers enabled: ${ENABLE_WORKERS}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
};

const gracefulShutdown = async () => {
  console.log('Graceful shutdown initiated');

  if (server) {
    server.close(async () => {
      console.log('HTTP server closed');
      try {
        await disconnectAll();
        console.log('All database connections closed');
        process.exit(0);
      } catch (error) {
        console.error('Error closing database connections:', error.message);
        process.exit(1);
      }
    });

    // Force shutdown after 30 seconds
    setTimeout(() => {
      console.error('Forced shutdown after 30 seconds');
      process.exit(1);
    }, 30000);
  }
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

startServer();
