import { app, ensureDbInitialized } from './app';
import { pool } from './db';
import { redis } from './utils/redis';
import { logger } from './utils/logger';
import { closeWebhookWorker } from './jobs/webhookWorker';

const PORT = process.env.PORT || 4000;

pool
  .query('SELECT 1')
  .then(async () => {
    logger.info('Connected to PostgreSQL');
    await ensureDbInitialized();
  })
  .catch((err) => logger.error({ err }, 'PostgreSQL connection error'));

redis
  .ping()
  .then(() => logger.info('Connected to Redis'))
  .catch((err) => logger.error({ err }, 'Redis connection error'));

redis.on('error', (err) => {
  logger.error({ err }, 'Redis error');
});

const server = app.listen(PORT, () => {
  logger.info(`Relay API running on port ${PORT}`);
});

const shutdown = () => {
  server.close(async () => {
    await closeWebhookWorker();
    await Promise.allSettled([pool.end(), redis.quit()]);
    process.exit(0);
  });
};

process.once('SIGUSR2', shutdown);
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

export { app, pool, redis };
