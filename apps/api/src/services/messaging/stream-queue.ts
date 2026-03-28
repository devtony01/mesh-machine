import config from 'config';
import logger from 'logger';
import redisClient from 'redis-client';
import { MessageProducer } from 'services/messaging';
import type { Message } from 'services/messaging/types';

import { createQueue, createWorker } from 'services/queue/bullmq-client';

export type StreamQueueJob = {
  streamName: string;
  message: Message;
};

const queueName = `streams-${config.APP_ENV}`;

const queue = createQueue(queueName);

const defaultJobOptions = {
  attempts: 5,
  backoff: {
    type: 'exponential' as const,
    delay: 1000,
  },
  removeOnComplete: 1000,
  removeOnFail: 1000,
};

export const enqueueStreamMessage = async (job: StreamQueueJob) => {
  await queue.add('publish', job, defaultJobOptions);
};

export const startStreamsWorker = () => {
  if (!config.REDIS_URI) return null;

  const producer = new MessageProducer(redisClient, {
    consumerGroup: 'chat-gateway-group',
    maxLength: 10000,
    messageTtl: 86400,
  });

  const worker = createWorker<StreamQueueJob>(
    queueName,
    async (job) => {
      const { streamName, message } = job.data;

      producer.addRoute({
        messageType: message.type,
        stream: {
          streamName,
          consumerGroup: 'chat-gateway-group',
          maxLength: 10000,
          messageTtl: 86400,
        },
        autoCreateGroup: true,
      });

      await producer.send(message, false);
    },
    {
      concurrency: 5,
    },
  );

  worker.on('completed', (job) => {
    logger.debug('[Streams Queue] Published stream message', { id: job.id });
  });

  worker.on('failed', (job, error) => {
    logger.error('[Streams Queue] Failed to publish stream message', {
      id: job?.id,
      error: error?.message || String(error),
    });
  });

  return worker;
};
