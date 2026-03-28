import type { Message, RedisStreamEntry, RedisXReadGroupResult } from '../types';

export type BatchEntry = {
  streamName: string;
  message: Message;
  maxLength?: number;
  consumerGroup?: string;
  autoCreateGroup?: boolean;
};

export type ParsedEntry = {
  messageId: string;
  message: Message;
};

export type RouteResolver = (message: Message, streamName: string) => BatchEntry;

export type StreamBatch = { groupKey: string; streamName: string; entries: RedisStreamEntry[] };
export type ProducerBatch = { streamName: string; entries: BatchEntry[] };

export type ReadGroupResult = RedisXReadGroupResult;
