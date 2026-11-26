import Redis from 'ioredis';
import { logger } from './logger';

let redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

// Upstash requires TLS. Often the provided URL uses redis:// or https:// instead of rediss://
if (redisUrl.includes('upstash.io')) {
  if (redisUrl.startsWith('redis://')) {
    redisUrl = redisUrl.replace('redis://', 'rediss://');
  } else if (redisUrl.startsWith('https://')) {
    redisUrl = redisUrl.replace('https://', 'rediss://');
  }
}

const isServerless = Boolean(process.env.VERCEL);

export const redis = new Redis(redisUrl, {
  maxRetriesPerRequest: isServerless ? 1 : null,
  connectTimeout: 2000,
  lazyConnect: isServerless,
  enableOfflineQueue: !isServerless,
  ...(isServerless
    ? {
        retryStrategy: (times: number) => (times > 1 ? null : 200),
      }
    : {}),
});

// Prevent unhandled 'error' events from crashing serverless functions when Redis is unreachable
redis.on('error', (err) => {
  logger.warn({ err: err.message }, 'Redis client error');
});
