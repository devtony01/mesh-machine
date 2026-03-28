/**
 * Generic Message Consumer
 * 
 * Inspired by Brighter's RedisMessageConsumer but designed for Redis Streams.
 * Handles any message type with consumer groups for horizontal scaling.
 */

import { Redis } from 'ioredis';
import logger from 'logger';
import { isArray } from 'lodash';
import {
  Message,
  ConsumerConfig,
  MessageHandler,
  ProcessingResult,
  MessageProcessingError,
  StreamStats,
  RedisStreamEntry,
  RedisXReadGroupResult,
} from './types';
import { Pipeline } from './pipeline/pipeline';
import {
  AutoClaimResultToStreamBatchTransform,
  ReadGroupResultToStreamBatchTransform,
  StreamEntryToMessageTransform,
} from './pipeline/transforms';
import { StreamResultsWritable, HandleMessageWritable } from './pipeline/writables';
import { StreamsClient } from './redis/streams-client';
import type { BatchStrategy as BatchStrategyContract } from './strategies/batching/batch.types';
import { BatchAdapter } from './strategies/batch.registry';

/**
 * Redis Streams message consumer.
 *
 * Inputs: Redis client + ConsumerConfig.
 * Outputs: handler side-effects; messages are XACKed or DLQ'd.
 */
export class MessageConsumer {
  private redis: Redis;
  private config: ConsumerConfig;
  private handlers: Map<string, MessageHandler> = new Map();
  private running: boolean = false;
  private processingPromise: Promise<void> | null = null;
  private streamPipeline: Pipeline;
  private streamClient: StreamsClient;
  private batchAdapter?: BatchAdapter;
  private batchStrategy?: BatchStrategyContract;

  /**
   * @param redis Redis client used for XREADGROUP/XACK.
   * @param config Consumer configuration (streams, group, ids, etc).
   * @param strategyAdapter Adapter that selects grouping + batch policy.
   */
  constructor(
    redis: Redis,
    config: ConsumerConfig,
    batchAdapter?: new () => BatchAdapter
  ) {
    this.redis = redis;
    this.config = {
      batchSize: 100,
      blockTimeout: 5000,
      autoClaimTimeout: 60000, // 1 minute
      ...config,
    };
    this.streamPipeline = new Pipeline();
    this.streamClient = new StreamsClient(this.redis);
    this.batchAdapter = batchAdapter ? new batchAdapter() : undefined;
    this.batchStrategy = this.batchAdapter?.getPolicy(this.config);
    
    // Ensure consumer groups exist when Redis is ready (Brighter pattern)
    this.ensureConsumerGroupsWhenReady();
  }

  /**
   * Ensure consumer groups exist once Redis is ready.
   */
  private ensureConsumerGroupsWhenReady(): void {
    const setupGroups = async () => {
      try {
        for (const streamName of this.config.streams) {
          try {
            await this.streamClient.ensureGroup(streamName, this.config.consumerGroup);
            logger.debug('MessageConsumer: Consumer group created', {
              streamName,
              consumerGroup: this.config.consumerGroup,
              consumerId: this.config.consumerId,
            });
          } catch (error) {
            // Group might already exist, which is fine
            if (error instanceof Error && error.message.includes('BUSYGROUP')) {
              logger.debug('MessageConsumer: Consumer group already exists', {
                streamName,
                consumerGroup: this.config.consumerGroup,
                consumerId: this.config.consumerId,
              });
            } else {
              logger.warn('MessageConsumer: Failed to create consumer group', {
                streamName,
                consumerGroup: this.config.consumerGroup,
                error: error instanceof Error ? error.message : String(error),
              });
            }
          }
        }
      } catch (error) {
        logger.error('MessageConsumer: Error setting up consumer groups', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    };
    
    this.redis.once('ready', setupGroups);
  }

  /**
   * Register a handler for an exact message type.
   * @param messageType Message type key (e.g. "message:create").
   * @param handler Handler to invoke for matching messages.
   */
  public onMessage<TPayload = unknown>(
    messageType: string,
    handler: MessageHandler<TPayload>
  ): void {
    this.handlers.set(messageType, handler as MessageHandler);
    
    logger.debug('MessageConsumer: Handler registered', {
      messageType,
      consumerId: this.config.consumerId,
    });
  }

  /**
   * Start the consumer loop (claim + read).
   */
  public async start(): Promise<void> {
    if (this.running) {
      logger.warn('MessageConsumer: Already running', {
        consumerId: this.config.consumerId,
      });
      return;
    }

    this.running = true;
    
    logger.info('MessageConsumer: Starting', {
      consumerId: this.config.consumerId,
      consumerGroup: this.config.consumerGroup,
      streams: this.config.streams,
    });

    // Start the main processing loop
    this.processingPromise = this.processMessages();
    
    // Handle any startup errors
    this.processingPromise.catch((error) => {
      logger.error('MessageConsumer: Processing loop failed', {
        consumerId: this.config.consumerId,
        error: error instanceof Error ? error.message : String(error),
      });
      this.running = false;
    });
  }

  /**
   * Stop the consumer loop and await in-flight processing.
   */
  public async stop(): Promise<void> {
    if (!this.running) {
      return;
    }

    logger.info('MessageConsumer: Stopping', {
      consumerId: this.config.consumerId,
    });

    this.running = false;

    // Wait for current processing to complete
    if (this.processingPromise) {
      await this.processingPromise;
    }

    logger.info('MessageConsumer: Stopped', {
      consumerId: this.config.consumerId,
    });
  }

  /**
   * Main processing loop: claim pending + read new messages.
   */
  private async processMessages(): Promise<void> {
    while (this.running) {
      try {
        // First, try to claim any pending messages from failed consumers
        await this.claimPendingMessages();

        // Then read new messages
        await this.readNewMessages();
      } catch (error) {
        logger.error('MessageConsumer: Error in processing loop', {
          consumerId: this.config.consumerId,
          error: error instanceof Error ? error.message : String(error),
        });

        // Brief pause before retrying to avoid tight error loops
        await this.sleep(1000);
      }
    }
  }

  /**
   * Read new messages from streams via XREADGROUP.
   */
  private async readNewMessages(): Promise<void> {
    try {
      const result = await this.streamClient.readGroup({
        consumerGroup: this.config.consumerGroup,
        consumerId: this.config.consumerId,
        streams: this.config.streams,
        batchSize: this.config.batchSize!,
        blockTimeout: this.config.blockTimeout!,
      });

      if (result && result.length > 0) {
        await this.processReadResults(result);
      }
    } catch (error) {
      // Handle timeout gracefully (not an error)
      if (error instanceof Error && error.message.includes('timeout')) {
        return;
      }
      
      throw error;
    }
  }

  /**
   * Claim pending messages from failed consumers via XAUTOCLAIM.
   */
  private async claimPendingMessages(): Promise<void> {
    for (const streamName of this.config.streams) {
      try {
        // Use XAUTOCLAIM to automatically claim old pending messages
        const claimed = await this.streamClient.autoClaim({
          streamName,
          consumerGroup: this.config.consumerGroup,
          consumerId: this.config.consumerId,
          minIdleTime: this.config.autoClaimTimeout!,
          startId: '0-0',
          count: this.config.batchSize!,
        });

        if (claimed && isArray(claimed[1]) && claimed[1].length > 0) {
          logger.info('MessageConsumer: Claimed pending messages', {
            streamName,
            consumerId: this.config.consumerId,
            messageCount: claimed[1].length,
          });

          await this.streamPipeline.run(
            this.streamPipeline.from([claimed]),
            new AutoClaimResultToStreamBatchTransform(streamName),
            new StreamResultsWritable((name, entries, groupKey) =>
              this.processStreamEntries(name, entries, this.getDlqStreamName(groupKey), this.getDlqMeta(groupKey))
            )
          );
        }
      } catch (error) {
        logger.warn('MessageConsumer: Failed to claim pending messages', {
          streamName,
          consumerId: this.config.consumerId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  /**
   * Process entries from a specific stream.
   * @param streamName Stream key.
   * @param entries Raw Redis stream entries.
   * @param dlqStreamName DLQ stream key (optional).
   * @param dlqMeta DLQ metadata (optional).
   */
  private async processStreamEntries(
    streamName: string,
    entries: RedisStreamEntry[],
    dlqStreamName?: string,
    dlqMeta?: Record<string, string>
  ): Promise<void> {
    const ackMessage = async (messageId: string) => {
      await this.streamClient.ack(streamName, this.config.consumerGroup, messageId);
    };

    const sendToDlq = async (chunk: { messageId: string; message: Message }, errorMessage?: string, retryable?: boolean) => {
      if (!dlqStreamName) {
        return;
      }

      const dlqMessage = this.buildDlqMessage(chunk, errorMessage, retryable, streamName, dlqMeta);
      await this.streamClient.add(dlqStreamName, dlqMessage);
    };

    const writable = new HandleMessageWritable(
      streamName,
      ackMessage,
      sendToDlq,
      this.config.consumerId,
      (message) => this.handleMessage(message),
      dlqStreamName,
      dlqMeta
    );

    await this.streamPipeline.run(
      this.streamPipeline.from(entries),
      new StreamEntryToMessageTransform((messageId, fields) => this.parseMessage(messageId, fields)),
      writable
    );
  }

  /**
   * Stream XREADGROUP results through grouping + batching + per-stream handling.
   * @param results Raw XREADGROUP response.
   */
  private async processReadResults(results: RedisXReadGroupResult): Promise<void> {
    await this.streamPipeline.run(
      this.streamPipeline.from([results]),
      new ReadGroupResultToStreamBatchTransform(),
      new StreamResultsWritable((streamName, entries, groupKey) =>
        this.processStreamEntries(
          streamName,
          entries,
          this.getDlqStreamName(groupKey),
          this.getDlqMeta(groupKey)
        )
      )
    );
  }

  /**
   * Build DLQ metadata for a batch group.
   */
  private getDlqMeta(groupKey: string): Record<string, string> {
    return {
      groupKey,
      batchAdapter: this.batchAdapter?.constructor.name ?? 'none',
    };
  }

  /**
   * Build a DLQ message wrapping the original message + metadata.
   */
  private buildDlqMessage(
    chunk: { messageId: string; message: Message },
    errorMessage?: string,
    retryable?: boolean,
    sourceStream?: string,
    dlqMeta?: Record<string, string>
  ): Message {
    const payload = {
      originalMessage: chunk.message,
      error: errorMessage ?? 'Unknown error',
      retryable: Boolean(retryable),
      failedAt: Date.now(),
      consumerId: this.config.consumerId,
      sourceStream: sourceStream ?? 'unknown',
      messageId: chunk.messageId,
      meta: dlqMeta ?? {},
    };

    return {
      id: chunk.messageId,
      type: `dlq:${chunk.message.type}`,
      resource: chunk.message.resource,
      payload,
      timestamp: Date.now(),
      from: chunk.message.from,
      to: chunk.message.to,
      metadata: {
        dlq: true,
        ...dlqMeta,
      },
    };
  }

  /**
   * Resolve DLQ stream name for a group.
   */
  private getDlqStreamName(groupKey: string): string {
    const safeGroupKey = groupKey === '*' ? 'all' : groupKey;
    return `dlq:${safeGroupKey}`;
  }

  /**
   * Parse a Redis stream entry into a Message.
   * @param messageId Redis stream ID.
   * @param fields Flat field list.
   */
  private parseMessage(messageId: string, fields: string[]): Message {
    const data: Record<string, string> = {};
    
    // Redis returns fields as flat array: [key1, value1, key2, value2, ...]
    for (let i = 0; i < fields.length; i += 2) {
      data[fields[i]] = fields[i + 1];
    }

    const message: Message = {
      id: data.id || messageId,
      type: data.type,
      resource: data.resource ? JSON.parse(data.resource) : { type: 'unknown', id: 'unknown' },
      payload: data.payload ? JSON.parse(data.payload) : {},
      timestamp: parseInt(data.timestamp, 10),
      from: data.from ? JSON.parse(data.from) : { type: 'unknown', id: 'unknown' },
      to: data.to ? JSON.parse(data.to) : { type: 'unknown', id: 'unknown' },
    };

    // Optional fields
    if (data.requestId) {
      message.requestId = data.requestId;
    }
    
    if (data.priority) {
      message.priority = parseInt(data.priority, 10);
    }
    
    if (data.ttl) {
      message.ttl = parseInt(data.ttl, 10);
    }
    
    if (data.metadata) {
      message.metadata = JSON.parse(data.metadata);
    }

    return message;
  }

  /**
   * Resolve a handler and execute it.
   * @param message Parsed message payload.
   * @returns ProcessingResult for ack/DLQ decisions.
   */
  private async handleMessage(message: Message): Promise<ProcessingResult> {
    try {
      // First try exact match
      let handler = this.handlers.get(message.type);
      
      // If no exact match, try pattern matching
      if (!handler) {
        for (const [key, patternHandler] of this.handlers) {
          if (key.startsWith('pattern:')) {
            const regexPattern = key.substring(8); // Remove 'pattern:' prefix
            const regex = new RegExp(`^${regexPattern}$`);
            
            if (regex.test(message.type)) {
              handler = patternHandler;
              break;
            }
          }
        }
      }

      if (!handler) {
        logger.warn('MessageConsumer: No handler found for message type', {
          messageType: message.type,
          messageId: message.id,
          consumerId: this.config.consumerId,
        });
        
        return {
          success: false,
          error: `No handler found for message type: ${message.type}`,
          retry: false,
        };
      }

      // Call the handler
      await handler(message);
      
      return { success: true };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      if (error instanceof MessageProcessingError) {
        return {
          success: false,
          error: errorMessage,
          retry: error.retryable,
        };
      }
      
      return {
        success: false,
        error: errorMessage,
        retry: true, // Default to retryable for unknown errors
      };
    }
  }

  /**
   * Get consumer statistics and pending counts.
   */
  public async getStats(): Promise<{
    consumerId: string;
    consumerGroup: string;
    streams: StreamStats[];
    pendingMessages: number;
  }> {
    const streamStats: StreamStats[] = [];
    let totalPending = 0;

    for (const streamName of this.config.streams) {
      try {
        // Get stream info
        const streamInfo = await this.streamClient.getStreamInfo(streamName);
        
        // Get pending messages for this consumer
        const pendingInfo = await this.streamClient.getPendingSummary(
          streamName,
          this.config.consumerGroup
        );
        
        const pending = isArray(pendingInfo) ? pendingInfo.length : 0;
        totalPending += pending;

        // Parse stream info
        let messageCount = 0;
        let lastMessageId = '';
        
        if (isArray(streamInfo)) {
          for (let i = 0; i < streamInfo.length; i += 2) {
            const key = streamInfo[i];
            const value = streamInfo[i + 1];
            
            if (key === 'length') {
              messageCount = parseInt(value as string, 10);
            } else if (key === 'last-generated-id') {
              lastMessageId = value as string;
            }
          }
        }

        streamStats.push({
          streamName,
          messageCount,
          consumerGroups: 1, // We know at least our group exists
          pendingMessages: pending,
          lastMessageId,
        });
      } catch (error) {
        logger.warn('MessageConsumer: Failed to get stream stats', {
          streamName,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return {
      consumerId: this.config.consumerId,
      consumerGroup: this.config.consumerGroup,
      streams: streamStats,
      pendingMessages: totalPending,
    };
  }

  /**
   * Sleep helper.
   * @param ms Milliseconds to wait.
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Check if consumer loop is running.
   */
  public isRunning(): boolean {
    return this.running;
  }

  /**
   * Get registered handlers.
   */
  public getHandlers(): Map<string, MessageHandler> {
    return new Map(this.handlers);
  }

  /**
   * Remove a handler for a message type.
   * @param messageType Message type key.
   * @returns True if removed.
   */
  public removeHandler(messageType: string): boolean {
    const removed = this.handlers.delete(messageType);
    
    if (removed) {
      logger.debug('MessageConsumer: Handler removed', {
        messageType,
        consumerId: this.config.consumerId,
      });
    }
    
    return removed;
  }

}
