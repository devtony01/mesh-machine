import type { Redis } from 'ioredis';

import type {
  Message,
  RedisStreamEntry,
  RedisXAutoClaimResult,
  RedisXInfoStreamResponse,
  RedisXPendingSummary,
  RedisXReadGroupResult,
} from '../types';

export type ReadGroupParams = {
  consumerGroup: string;
  consumerId: string;
  streams: string[];
  batchSize: number;
  blockTimeout: number;
};

export type AutoClaimParams = {
  streamName: string;
  consumerGroup: string;
  consumerId: string;
  minIdleTime: number;
  startId: string;
  count: number;
};

/**
 * Streams client: wraps ioredis and exposes stream operations.
 */
export class StreamsClient {
  private redis: Redis;

  constructor(redis: Redis) {
    this.redis = redis;
  }

  /**
   * XREADGROUP raw wrapper.
   */
  public async readGroup(params: ReadGroupParams): Promise<RedisXReadGroupResult | null> {
    const args: string[] = [
      'GROUP',
      params.consumerGroup,
      params.consumerId,
      'COUNT',
      params.batchSize.toString(),
      'BLOCK',
      params.blockTimeout.toString(),
      'STREAMS',
      ...params.streams,
      ...params.streams.map(() => '>'),
    ];

    const result = await this.redis.xreadgroup(
      ...(args as unknown as [string, ...string[]])
    );

    return result as RedisXReadGroupResult | null;
  }

  /**
   * XAUTOCLAIM raw wrapper.
   */
  public async autoClaim(params: AutoClaimParams): Promise<RedisXAutoClaimResult | null> {
    const result = await this.redis.xautoclaim(
      params.streamName,
      params.consumerGroup,
      params.consumerId,
      params.minIdleTime,
      params.startId,
      'COUNT',
      params.count
    );

    return result as RedisXAutoClaimResult | null;
  }

  /**
   * XADD wrapper with optional MAXLEN.
   */
  public async add(streamName: string, message: Message, maxLength?: number): Promise<string> {
    const data = prepareStreamData(message);

    if (maxLength) {
      const result = await this.redis.xadd(
        streamName,
        'MAXLEN',
        '~',
        maxLength.toString(),
        '*',
        ...data
      );
      return result || '';
    }

    const result = await this.redis.xadd(streamName, '*', ...data);
    return result || '';
  }

  /**
   * XADD batched via Redis pipeline for a single stream.
   */
  public async addBatch(streamName: string, entries: BatchEntry[]): Promise<string[]> {
    const results: string[] = [];
    const batchPipeline = this.redis.pipeline();

    for (const entry of entries) {
      const data = prepareStreamData(entry.message);
      if (entry.maxLength) {
        batchPipeline.xadd(
          streamName,
          'MAXLEN',
          '~',
          entry.maxLength.toString(),
          '*',
          ...data
        );
      } else {
        batchPipeline.xadd(streamName, '*', ...data);
      }
    }

    const pipelineResults = await batchPipeline.exec();

    if (pipelineResults) {
      for (const [error, result] of pipelineResults) {
        if (error) {
          throw error;
        }
        results.push(result as string);
      }
    }

    return results;
  }

  /**
   * Ensure a consumer group exists for a stream (MKSTREAM).
   */
  public async ensureGroup(streamName: string, consumerGroup: string): Promise<void> {
    try {
      await this.redis.xgroup('CREATE', streamName, consumerGroup, '0', 'MKSTREAM');
    } catch (error) {
      if (error instanceof Error && error.message.includes('BUSYGROUP')) {
        return;
      }
      throw error;
    }
  }

  /**
   * XACK wrapper.
   */
  public async ack(streamName: string, consumerGroup: string, messageId: string): Promise<number> {
    return this.redis.xack(streamName, consumerGroup, messageId);
  }

  /**
   * XINFO STREAM raw wrapper.
   */
  public async getStreamInfo(streamName: string): Promise<RedisXInfoStreamResponse> {
    return this.redis.xinfo('STREAM', streamName) as RedisXInfoStreamResponse;
  }

  /**
   * XPENDING wrapper (range variant).
   */
  public async getPendingSummary(
    streamName: string,
    consumerGroup: string
  ): Promise<RedisXPendingSummary> {
    return this.redis.xpending(streamName, consumerGroup, '-', '+', '1') as RedisXPendingSummary;
  }
}

/**
 * Convert a Message into Redis stream field list.
 */
export const prepareStreamData = (message: Message): string[] => {
  const data: string[] = [];

  data.push('id', message.id);
  data.push('type', message.type);
  data.push('resource', JSON.stringify(message.resource));
  data.push('payload', JSON.stringify(message.payload));
  data.push('timestamp', message.timestamp.toString());
  data.push('from', JSON.stringify(message.from));
  data.push('to', JSON.stringify(message.to));

  if (message.requestId) {
    data.push('requestId', message.requestId);
  }

  if (message.priority) {
    data.push('priority', message.priority.toString());
  }

  if (message.ttl) {
    data.push('ttl', message.ttl.toString());
  }

  if (message.metadata) {
    data.push('metadata', JSON.stringify(message.metadata));
  }

  return data;
};
export type BatchEntry = {
  streamName: string;
  message: Message;
  maxLength?: number;
  consumerGroup?: string;
  autoCreateGroup?: boolean;
};
