import { Queue, Worker, Job } from 'bullmq';
import crypto from 'crypto';
import { redis } from '../utils/redis';
import { logger } from '../utils/logger';

interface WebhookPayload {
  url: string;
  secret: string;
  event: string;
  data: unknown;
}

const useBullMQ = !process.env.VERCEL && process.env.NODE_ENV !== 'test';

/** Signs and POSTs an outbound webhook payload with a bounded timeout. */
export async function deliverWebhookPayload(
  url: string,
  secret: string,
  event: string,
  data: unknown
): Promise<void> {
  const payloadString = JSON.stringify({
    event,
    payload: data,
    timestamp: new Date().toISOString(),
  });

  const signature = crypto
    .createHmac('sha256', secret || '')
    .update(payloadString)
    .digest('base64');

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Relay-Webhook-Dispatcher/1.0',
      'x-relay-signature': signature,
    },
    body: payloadString,
    signal: AbortSignal.timeout(4000),
  });

  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
}

export const webhookQueue = useBullMQ
  ? new Queue('webhook-queue', {
      connection: redis,
    })
  : null;

export const webhookWorker = useBullMQ
  ? new Worker(
      'webhook-queue',
      async (job: Job<WebhookPayload>) => {
        const { url, secret, event, data } = job.data;
        logger.info({ jobId: job.id, url, event }, 'Processing webhook job');

        try {
          await deliverWebhookPayload(url, secret, event, data);
          logger.info({ jobId: job.id, url }, 'Webhook delivered successfully');
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : String(error);
          logger.error({ jobId: job.id, url, error: message }, 'Failed to deliver webhook');
          throw error; // Let BullMQ handle retries
        }
      },
      {
        connection: redis,
        concurrency: 5,
      }
    )
  : null;

if (webhookWorker) {
  webhookWorker.on('completed', (job) => {
    logger.debug({ jobId: job.id }, 'Job completed');
  });

  webhookWorker.on('failed', (job, err) => {
    logger.warn({ jobId: job?.id, error: err.message }, 'Job failed');
  });
}

/** Dispatches a webhook via BullMQ on long-lived servers or directly in serverless runtimes. */
export async function dispatchWebhook(
  url: string,
  secret: string,
  event: string,
  data: unknown
): Promise<void> {
  if (webhookQueue) {
    await webhookQueue.add(
      'dispatch',
      { url, secret, event, data },
      {
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: true,
        removeOnFail: 100,
      }
    );
    return;
  }

  await deliverWebhookPayload(url, secret, event, data);
}

/** Closes the BullMQ worker and queue during graceful shutdown. */
export async function closeWebhookWorker(): Promise<void> {
  await Promise.allSettled([webhookWorker?.close(), webhookQueue?.close()]);
}
