import { configStatus, env } from './config/env';
import { createApp } from './app';
import { checkDatabaseConnection, closeDatabase } from './db/index';

async function startServer() {
  try {
    if (!configStatus.isReady) {
      throw new Error(configStatus.reason);
    }
    const app = createApp();
    await checkDatabaseConnection();
    const server = app.listen(env.PORT, () => {
      console.log(`Murad Shop API server running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
    });

    const shutdown = async (signal: string) => {
      console.log(`Received ${signal}. Closing server and database pool...`);
      server.close(async () => {
        await closeDatabase();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('Failed to start Murad Shop API server:', error);
    await closeDatabase();
    process.exit(1);
  }
}

startServer();
