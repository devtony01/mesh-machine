import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Redis } from 'ioredis';
import { randomUUID } from 'node:crypto';
import { isArray } from 'lodash';

import { MessageConsumer } from '../MessageConsumer';
import { MessageProducer } from '../MessageProducer';
import type { Message } from '../types';
import { redisConnected } from '../../../test/setup';
import { CountBatchAdapter } from '../strategies/batch.registry';

const waitFor = async (check: () => boolean | Promise<boolean>, timeoutMs = 5000, intervalMs = 50) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error('Timed out waiting for condition');
};

describe('MessageConsumer (Redis Streams)', () => {
  let redis: Redis;
  let consumer: MessageConsumer;
  let producer: MessageProducer;
  const received: Message[] = [];

  const streamName = `test:stream:${randomUUID()}`;
  const consumerGroup = `test-group-${randomUUID()}`;
  const consumerId = `test-consumer-${randomUUID()}`;

  beforeAll(async () => {
    if (!redisConnected) {
      return;
    }

    redis = new Redis(process.env.REDIS_URI ?? 'redis://localhost:6379', {
      lazyConnect: true,
    });

    consumer = new MessageConsumer(
      redis,
      {
        streams: [streamName],
        consumerGroup,
        consumerId,
        batchSize: 10,
        blockTimeout: 1000,
      },
      CountBatchAdapter
    );

    producer = new MessageProducer(redis, {
      consumerGroup,
    });

    await redis.connect();
  });

  afterAll(async () => {
    if (!redisConnected) {
      return;
    }

    await consumer?.stop();
    await redis?.del(streamName);
    await redis?.quit();
  });

  it('processes and acknowledges messages via stream processing', async () => {
    if (!redisConnected) {
      return;
    }

    consumer.onMessage('message:created', async (message) => {
      received.push(message);
    });

    producer.addRoute({
      messageType: 'message:created',
      stream: {
        streamName,
        consumerGroup,
        maxLength: 1000,
      },
      autoCreateGroup: true,
    });

    await consumer.start();

    const message: Message = {
      id: randomUUID(),
      type: 'message:created',
      resource: { type: 'message', id: '1' },
      payload: { text: 'hello' },
      timestamp: Date.now(),
      from: { type: 'user', id: 'user-1' },
      to: { type: 'room', id: 'room-1' },
    };

    await producer.send(message, true);

    await waitFor(() => received.length === 1);

    const pending = await redis.xpending(streamName, consumerGroup);
    const pendingCount = isArray(pending) ? Number(pending[0]) : 0;

    expect(received[0]?.id).toBe(message.id);
    expect(pendingCount).toBe(0);
  });
});
