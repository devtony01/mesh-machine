import crypto from 'node:crypto';

import ioEmitter from 'io-emitter';
import logger from 'logger';
import redisClient from 'redis-client';
import { MessageConsumer } from 'services/messaging';

import { JOB_STREAM } from 'app-constants';
import { JobStatus } from 'enums';

import jobService from './job.service';

const streams = [JOB_STREAM];
const consumerGroup = 'jobs-gateway-group';

const consumer = new MessageConsumer(redisClient, {
  consumerId: `jobs-consumer-${crypto.randomUUID().slice(0, 8)}`,
  consumerGroup,
  streams,
});

const handleUpdate = async (message: any) => {
  try {
    if (!message?.payload || !message?.to?.id) {
      logger.error('Invalid message structure for jobs consumer', { message });
      return;
    }

    const { eventName, data } = message.payload as { eventName?: string; data?: Record<string, any> };

    if (!eventName || !data?.jobId) {
      logger.error('Missing eventName or jobId for jobs consumer', { payload: message.payload });
      return;
    }

    await jobService.updateOne(
      { _id: data.jobId },
      () => ({
        status: (data.status as JobStatus) ?? JobStatus.Running,
        pipeline: data.pipeline ?? undefined,
        result: data.result ?? null,
        metrics: data.metrics ?? null,
        inferenceId: data.inferenceId ?? data.callId ?? undefined,
        error: data.error ?? null,
      }),
    );

    ioEmitter.publishToRoom(message.to.id, eventName, data);
  } catch (error) {
    logger.error('Error processing message in jobs consumer', {
      error: error instanceof Error ? error.message : String(error),
      messageId: message?.id,
    });
  }
};

consumer.onMessage('job:updated', handleUpdate);

redisClient.once('ready', async () => {
  await consumer.start();
  logger.info('Jobs stream consumer started');
});

export default {
  getStats: () => consumer.getStats(),
  dispose: async () => {
    await consumer.stop();
    logger.info('Jobs stream consumer disposed');
  },
};

// todo: move to modal.consumer.ts