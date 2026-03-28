import { Writable } from 'node:stream';
import logger from 'logger';
import type { Message, MessageHandler, RedisStreamEntry } from '../types';
import type { ParsedEntry, StreamBatch } from './types';

/**
 * Writable that dispatches a stream batch to a handler.
 */
export class StreamResultsWritable extends Writable {
  private handleStream: (streamName: string, entries: RedisStreamEntry[], groupKey: string) => Promise<void>;

  /**
   * @param handleStream Per-stream handler.
   */
  constructor(handleStream: (streamName: string, entries: RedisStreamEntry[], groupKey: string) => Promise<void>) {
    super({ objectMode: true });
    this.handleStream = handleStream;
  }

  /**
   * Write handler for StreamBatch chunks.
   */
  async _write(
    chunk: StreamBatch,
    _encoding: BufferEncoding,
    callback: (error?: Error | null) => void
  ) {
    try {
      await this.handleStream(chunk.streamName, chunk.entries, chunk.groupKey);
      callback();
    } catch (error) {
      callback(error as Error);
    }
  }
}

/**
 * Writable that invokes a message handler, ACKs, and writes to DLQ on failure.
 */
export class HandleMessageWritable extends Writable {
  private streamName: string;
  private ackMessage: (messageId: string) => Promise<void>;
  private sendToDlq: (chunk: ParsedEntry, errorMessage?: string, retryable?: boolean) => Promise<void>;
  private consumerId: string;
  private handleMessage: MessageHandler;
  private dlqStreamName?: string;
  private dlqMeta?: Record<string, string>;

  /**
   * @param streamName Stream key.
   * @param redis Redis client.
   * @param consumerGroup Consumer group.
   * @param consumerId Consumer ID.
   * @param handleMessage Handler invocation.
   * @param dlqStreamName DLQ stream key (optional).
   * @param dlqMeta DLQ metadata (optional).
   */
  constructor(
    streamName: string,
    ackMessage: (messageId: string) => Promise<void>,
    sendToDlq: (chunk: ParsedEntry, errorMessage?: string, retryable?: boolean) => Promise<void>,
    consumerId: string,
    handleMessage: MessageHandler,
    dlqStreamName?: string,
    dlqMeta?: Record<string, string>
  ) {
    super({ objectMode: true });
    this.streamName = streamName;
    this.ackMessage = ackMessage;
    this.sendToDlq = sendToDlq;
    this.consumerId = consumerId;
    this.handleMessage = handleMessage;
    this.dlqStreamName = dlqStreamName;
    this.dlqMeta = dlqMeta;
  }

  /**
   * Process one parsed entry, then ACK or DLQ.
   */
  async _write(chunk: ParsedEntry, _encoding: BufferEncoding, callback: (error?: Error | null) => void) {
    try {
      const result = await this.handleMessage(chunk.message);

      if (result.success) {
        await this.ackMessage(chunk.messageId);
      } else if (result.retry) {
        logger.warn('MessageConsumer: Message processing failed, will retry', {
          messageId: chunk.messageId,
          messageType: chunk.message.type,
          error: result.error,
          retryDelay: result.retryDelay,
        });
        await this.sendToDlq(chunk, result.error, true);
        await this.ackMessage(chunk.messageId);
      } else {
        logger.error('MessageConsumer: Message processing failed permanently', {
          messageId: chunk.messageId,
          messageType: chunk.message.type,
          error: result.error,
        });
        await this.sendToDlq(chunk, result.error, false);
        await this.ackMessage(chunk.messageId);
      }

      callback();
    } catch (error) {
      logger.error('MessageConsumer: Error processing message', {
        messageId: chunk.messageId,
        streamName: this.streamName,
        error: error instanceof Error ? error.message : String(error),
      });

      try {
        await this.sendToDlq(chunk, error instanceof Error ? error.message : String(error), true);
        await this.ackMessage(chunk.messageId);
      } catch (ackError) {
        logger.error('MessageConsumer: Failed to acknowledge message', {
          messageId: chunk.messageId,
          streamName: this.streamName,
          error: ackError instanceof Error ? ackError.message : String(ackError),
        });
      }

      callback();
    }
  }

  /**
   * Build a DLQ payload with metadata.
   */
  public buildDlqPayload(chunk: ParsedEntry, errorMessage?: string, retryable: boolean = false) {
    return {
      originalMessage: chunk.message,
      error: errorMessage ?? 'Unknown error',
      retryable,
      failedAt: Date.now(),
      consumerId: this.consumerId,
      sourceStream: this.streamName,
      messageId: chunk.messageId,
      meta: this.dlqMeta ?? {},
    };
  }
}
