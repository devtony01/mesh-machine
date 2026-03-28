import { Queue, Worker, QueueEvents, type QueueOptions, type WorkerOptions } from 'bullmq';
import { Redis } from 'ioredis';

import config from 'config';
import logger from 'logger';

let connection: Redis | null = null;

const getConnection = (): Redis => {
  if (connection) return connection;

  if (!config.REDIS_URI) {
    throw new Error('REDIS_URI is required for BullMQ');
  }

  connection = new Redis(config.REDIS_URI, {
    maxRetriesPerRequest: null,
  });

  connection.on('error', (error) => {
    logger.error(`[BullMQ] Redis connection error: ${error.message || error}`);
  });

  return connection;
};

export const createQueue = (name: string, options: QueueOptions = {}) =>
  new Queue(name, {
    connection: getConnection(),
    ...options,
  });

export const createWorker = <TData = unknown, TResult = unknown>(
  name: string,
  processor: (job: { id?: string; name: string; data: TData }) => Promise<TResult> | TResult,
  options: WorkerOptions = {},
) =>
  new Worker<TData, TResult>(
    name,
    async (job) => processor(job),
    {
      connection: getConnection(),
      ...options,
    },
  );

export const createQueueEvents = (name: string) =>
  new QueueEvents(name, {
    connection: getConnection(),
  });

export const closeBullmq = async () => {
  if (!connection) return;
  await connection.quit();
  connection = null;
};
