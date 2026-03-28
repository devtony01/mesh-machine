import { Transform } from 'node:stream';

import { isArray } from 'lodash';

import type {
  Message,
  RedisStreamEntry,
  RedisStreamReadResult,
  RedisXAutoClaimResult,
  RedisXReadGroupResult,
} from '../types';
import { generateSimpleStreamName, generateStreamName } from '../helpers';
import type { BatchEntry, ProducerBatch, RouteResolver, StreamBatch } from './types';

/**
 * Maps Message -> { streamName, message } based on routing preference.
 */
export class MessageToStreamRouteTransform extends Transform {
  private useSimpleRouting: boolean;

  /**
   * @param useSimpleRouting Whether to use simplified stream naming.
   */
  constructor(useSimpleRouting: boolean) {
    super({ objectMode: true });
    this.useSimpleRouting = useSimpleRouting;
  }

  _transform(
    message: Message,
    _encoding: BufferEncoding,
    callback: (error?: Error | null, data?: { streamName: string; message: Message }) => void
  ) {
    try {
      const streamName = this.useSimpleRouting
        ? generateSimpleStreamName(message.to)
        : generateStreamName(message.from, message.to);

      callback(null, { streamName, message });
    } catch (error) {
      callback(error as Error);
    }
  }
}

/**
 * Maps { streamName, message } into a BatchEntry using a route resolver.
 */
export class RouteToBatchEntryTransform extends Transform {
  private resolveRoute: RouteResolver;

  constructor(resolveRoute: RouteResolver) {
    super({ objectMode: true });
    this.resolveRoute = resolveRoute;
  }

  _transform(
    chunk: { streamName: string; message: Message },
    _encoding: BufferEncoding,
    callback: (error?: Error | null, data?: BatchEntry) => void
  ) {
    try {
      const entry = this.resolveRoute(chunk.message, chunk.streamName);
      callback(null, entry);
    } catch (error) {
      callback(error as Error);
    }
  }
}

/**
 * Groups BatchEntry items by streamName and emits ProducerBatch on flush.
 */
export class BatchEntriesByStreamTransform extends Transform {
  private entriesByStream = new Map<string, BatchEntry[]>();

  constructor() {
    super({ objectMode: true });
  }

  _transform(entry: BatchEntry, _encoding: BufferEncoding, callback: (error?: Error | null) => void) {
    if (!this.entriesByStream.has(entry.streamName)) {
      this.entriesByStream.set(entry.streamName, []);
    }

    this.entriesByStream.get(entry.streamName)!.push(entry);
    callback();
  }

  _flush(callback: (error?: Error | null, data?: ProducerBatch) => void) {
    try {
      for (const [streamName, entries] of this.entriesByStream) {
        this.push({ streamName, entries });
      }
      this.entriesByStream.clear();
      callback();
    } catch (error) {
      callback(error as Error);
    }
  }
}

/**
 * Converts raw Redis entry -> { messageId, message }.
 */
export class StreamEntryToMessageTransform extends Transform {
  private parseMessage: (messageId: string, fields: string[]) => Message;

  /**
   * @param parseMessage Parser for Redis field arrays.
   */
  constructor(parseMessage: (messageId: string, fields: string[]) => Message) {
    super({ objectMode: true });
    this.parseMessage = parseMessage;
  }

  /**
   * Parses one raw entry into a structured message object.
   */
  _transform(entry: RedisStreamEntry, _encoding: BufferEncoding, callback: (error?: Error | null, data?: { messageId: string; message: Message }) => void) {
    if (!isArray(entry) || entry.length < 2) {
      callback();
      return;
    }

    try {
      const [messageId, fields] = entry as [string, string[]];
      const message = this.parseMessage(messageId, fields);
      callback(null, { messageId, message });
    } catch (error) {
      callback(error as Error);
    }
  }
}

/**
 * Converts XREADGROUP response into per-stream batches.
 */
export class ReadGroupResultToStreamBatchTransform extends Transform {
  constructor() {
    super({ objectMode: true });
  }

  /**
   * Emits { groupKey, streamName, entries } for each stream tuple.
   */
  _transform(
    result: RedisXReadGroupResult,
    _encoding: BufferEncoding,
    callback: (error?: Error | null, data?: StreamBatch) => void
  ) {
    try {
      if (!isArray(result) || result.length === 0) {
        callback();
        return;
      }

      for (const batch of result) {
        if (!isArray(batch) || batch.length < 2) {
          continue;
        }

        const [streamName, entries] = batch as RedisStreamReadResult;
        if (!entries || entries.length === 0) {
          continue;
        }

        this.push({ groupKey: streamName, streamName, entries });
      }

      callback();
    } catch (error) {
      callback(error as Error);
    }
  }
}

/**
 * Converts XAUTOCLAIM response into a stream batch.
 */
export class AutoClaimResultToStreamBatchTransform extends Transform {
  private streamName: string;

  /**
   * @param streamName Stream key for claimed entries.
   */
  constructor(streamName: string) {
    super({ objectMode: true });
    this.streamName = streamName;
  }

  /**
   * Emits { groupKey, streamName, entries } for claimed entries.
   */
  _transform(
    result: RedisXAutoClaimResult,
    _encoding: BufferEncoding,
    callback: (error?: Error | null, data?: StreamBatch) => void
  ) {
    try {
      if (!isArray(result) || result.length < 2) {
        callback();
        return;
      }

      const entries = result[1];
      if (!entries || entries.length === 0) {
        callback();
        return;
      }

      this.push({ groupKey: this.streamName, streamName: this.streamName, entries });
      callback();
    } catch (error) {
      callback(error as Error);
    }
  }
}
