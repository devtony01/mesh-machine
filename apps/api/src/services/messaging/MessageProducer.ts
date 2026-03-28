/**
 * Generic Message Producer
 * 
 * Inspired by Brighter's RedisMessageProducer but designed for Redis Streams.
 * Uses from:to routing pattern for maximum flexibility.
 */

import { Writable } from 'node:stream';
import { Redis } from 'ioredis';
import logger from 'logger';
import { isArray } from 'lodash';
import { Message, MessageRoute, StreamConfig, MessageProcessingError } from './types';
import { Pipeline } from './pipeline/pipeline';
import { StreamsClient } from './redis/streams-client';
import {
  BatchEntriesByStreamTransform,
  MessageToStreamRouteTransform,
  RouteToBatchEntryTransform,
} from './pipeline/transforms';
import type { ProducerBatch } from './pipeline/types';
import { generateSimpleStreamName, generateStreamName } from './helpers';

/**
 * Redis Streams message producer.
 * 
 * Inputs: Redis client + optional default stream config.
 * Outputs: Message IDs for successfully enqueued messages.
 */
export class MessageProducer {
  private redis: Redis;
  private routes: Map<string, MessageRoute> = new Map();
  private defaultConfig: Partial<StreamConfig>;
  private streamPipeline: Pipeline;
  private streamClient: StreamsClient;

  /**
   * @param redis Redis client used for XADD and stream management.
   * @param defaultConfig Default stream configuration overrides.
   */
  constructor(redis: Redis, defaultConfig?: Partial<StreamConfig>) {
    this.redis = redis;
    this.defaultConfig = {
      consumerGroup: 'default-gateway-group',
      maxLength: 10000,
      messageTtl: 86400, // 24 hours
      batchSize: 100,
      blockTimeout: 5000,
      ...defaultConfig,
    };
    this.streamPipeline = new Pipeline();
    this.streamClient = new StreamsClient(this.redis);
  }

  /**
   * Register a route for a specific message type.
   * @param route Route config mapping message type -> stream config.
   */
  public addRoute(route: MessageRoute): void {
    this.routes.set(route.messageType, route);
    
    logger.debug('MessageProducer: Route added', {
      messageType: route.messageType,
      streamName: route.stream.streamName,
      consumerGroup: route.stream.consumerGroup,
    });
  }

  /**
   * Enqueue a single message using routing rules.
   * @param message Message payload.
   * @param useSimpleRouting If true, use `generateSimpleStreamName`.
   * @returns Redis stream message ID.
   */
  public async send<TPayload = unknown>(
    message: Message<TPayload>,
    useSimpleRouting: boolean = true
  ): Promise<string> {
    try {
      // Check if we have a pre-configured route for this message type
      let route = this.routes.get(message.type);
      let streamName: string;
      
      if (route) {
        // Use the configured route's stream name
        streamName = route.stream.streamName;
      } else {
        // Generate stream name based on routing preference
        streamName = useSimpleRouting 
          ? generateSimpleStreamName(message.to)
          : generateStreamName(message.from, message.to);
        
        // Create default route
        route = this.getOrCreateRoute(message.type, streamName);
      }
      
      // Ensure consumer group exists if auto-create is enabled
      if (route.autoCreateGroup) {
        await this.streamClient.ensureGroup(streamName, route.stream.consumerGroup);
      }

      // Add message to stream with optional max length
      const messageId = await this.streamClient.add(
        streamName,
        message as Message,
        route.stream.maxLength
      );

      logger.debug('MessageProducer: Message sent', {
        messageId,
        messageType: message.type,
        streamName,
        fromResource: `${message.from.type}:${message.from.id}`,
        toResource: `${message.to.type}:${message.to.id}`,
        timestamp: message.timestamp,
      });

      return messageId;
    } catch (error) {
      logger.error('MessageProducer: Failed to send message', {
        messageType: message.type,
        messageId: message.id,
        fromResource: `${message.from.type}:${message.from.id}`,
        toResource: `${message.to.type}:${message.to.id}`,
        error: error instanceof Error ? error.message : String(error),
      });
      
      throw new MessageProcessingError(
        `Failed to send message: ${error instanceof Error ? error.message : String(error)}`,
        message.id,
        message.type,
        true // retryable
      );
    }
  }

  /**
   * Enqueue a batch of messages (per-stream pipelined XADD).
   * @param messages Messages to enqueue.
   * @param useSimpleRouting If true, use `generateSimpleStreamName`.
   * @returns Array of Redis stream message IDs.
   */
  public async sendBatch<TPayload = unknown>(
    messages: Message<TPayload>[],
    useSimpleRouting: boolean = true
  ): Promise<string[]> {
    const results: string[] = [];

    const writable = new Writable({
      objectMode: true,
      write: async (batch: ProducerBatch, _encoding, callback) => {
        try {
          const consumerGroups = new Set(
            batch.entries
              .map((entry) => entry.consumerGroup ?? this.defaultConfig.consumerGroup!)
              .filter(Boolean)
          );

          for (const group of consumerGroups) {
            if (batch.entries.some((entry) => entry.autoCreateGroup)) {
              await this.streamClient.ensureGroup(batch.streamName, group);
            }
          }

          const ids = await this.streamClient.addBatch(batch.streamName, batch.entries);
          results.push(...ids);

          logger.debug('MessageProducer: Batch sent', {
            streamName: batch.streamName,
            messageCount: batch.entries.length,
          });

          callback();
        } catch (error) {
          callback(error as Error);
        }
      },
    });

    const routeResolver = (message: Message, streamName: string) => {
      const route = this.getOrCreateRoute(message.type, streamName);
      return {
        streamName,
        message,
        maxLength: route.stream.maxLength,
        consumerGroup: route.stream.consumerGroup,
        autoCreateGroup: route.autoCreateGroup,
      };
    };

    await this.streamPipeline.run(
      this.streamPipeline.from(messages as Message[]),
      new MessageToStreamRouteTransform(useSimpleRouting),
      new RouteToBatchEntryTransform(routeResolver),
      new BatchEntriesByStreamTransform(),
      writable
    );

    return results;
  }

  /**
   * Get an existing route or create a default route.
   * @param messageType Message type key.
   * @param streamName Computed stream name.
   * @returns Route configuration.
   */
  private getOrCreateRoute(messageType: string, streamName: string): MessageRoute {
    let route = this.routes.get(messageType);
    
    if (!route) {
      // Create default route for this message type
      route = {
        messageType,
        stream: {
          streamName,
          consumerGroup: this.defaultConfig.consumerGroup!,
          maxLength: this.defaultConfig.maxLength,
          messageTtl: this.defaultConfig.messageTtl,
          batchSize: this.defaultConfig.batchSize,
          blockTimeout: this.defaultConfig.blockTimeout,
        },
        autoCreateGroup: true,
      };
      
      this.routes.set(messageType, route);
      
      logger.debug('MessageProducer: Default route created', {
        messageType,
        streamName,
        consumerGroup: route.stream.consumerGroup,
      });
    }
    
    return route;
  }

  /**
   * Convert a Message into Redis stream field list.
   * @param message Message payload.
   * @returns Flat field list for XADD.
   */
  /**
   * Get basic stream stats via XINFO STREAM.
   * @param streamName Stream key.
   * @returns Parsed stream stats.
   */
  public async getStreamStats(streamName: string) {
    try {
      const info = await this.streamClient.getStreamInfo(streamName);
      
      // Parse Redis stream info response
      const stats = {
        streamName,
        messageCount: 0,
        consumerGroups: 0,
        lastMessageId: '',
      };
      
      // Redis returns info as array of key-value pairs
      if (isArray(info)) {
        for (let i = 0; i < info.length; i += 2) {
          const key = info[i];
          const value = info[i + 1];
          
          switch (key) {
            case 'length':
              stats.messageCount = parseInt(value as string, 10);
              break;
            case 'last-generated-id':
              stats.lastMessageId = value as string;
              break;
            case 'groups':
              stats.consumerGroups = parseInt(value as string, 10);
              break;
          }
        }
      }
      
      return stats;
    } catch (error) {
      logger.error('MessageProducer: Failed to get stream stats', {
        streamName,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get all configured routes.
   * @returns Copy of routes map.
   */
  public getRoutes(): Map<string, MessageRoute> {
    return new Map(this.routes);
  }

  /**
   * Remove a route configuration.
   * @param messageType Message type key.
   * @returns True if removed.
   */
  public removeRoute(messageType: string): boolean {
    const removed = this.routes.delete(messageType);
    
    if (removed) {
      logger.debug('MessageProducer: Route removed', { messageType });
    }
    
    return removed;
  }

  /**
   * Clear internal route cache.
   */
  public async dispose(): Promise<void> {
    // Redis client cleanup is handled by the main redis client
    this.routes.clear();
    logger.info('MessageProducer: Disposed');
  }
}
