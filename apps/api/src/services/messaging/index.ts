/**
 * Generic Messaging System
 * 
 * Exports all messaging components for easy import.
 * This system is inspired by Brighter but designed for Redis Streams scalability.
 */

// Core types
export * from './types';

// Main components
export { MessageProducer } from './MessageProducer';
export { MessageConsumer } from './MessageConsumer';
export { Pipeline } from './pipeline/pipeline';
export { StreamsClient } from './redis/streams-client';
export { enqueueStreamMessage, startStreamsWorker } from './stream-queue';
export { CountBatchStrategy, IntervalBatchStrategy, CountOrIntervalBatchStrategy, PriorityBatchStrategy } from './strategies/batching';
export { BatchAdapter, CountBatchAdapter, IntervalBatchAdapter, CountOrIntervalBatchAdapter, PriorityBatchAdapter, batchAdapters } from './strategies/batch.registry';

// Utility functions for creating messages and resources
export {
  createResource,
  createMessageType,
  parseMessageType,
  generateStreamName,
  generateSimpleStreamName,
  parseStreamName,
  matchesMessageType,
} from './helpers';

/**
 * Example usage:
 * 
 * ```typescript
 * import { 
 *   MessageProducer, 
 *   MessageConsumer, 
 *   createResource, 
 *   createMessageType,
 *   Message 
 * } from './services/messaging';
 * import redisClient from 'redis-client';
 * 
 * // Create producer
 * const producer = new MessageProducer(redisClient);
 * 
 * // Send a message
 * const message: Message = {
 *   id: 'msg-123',
 *   type: createMessageType('message', 'create'),
 *   resource: createResource('message', 'msg-123'),
 *   payload: { content: 'Hello world!' },
 *   timestamp: Date.now(),
 *   from: createResource('user', 'user-456'),
 *   to: createResource('room', 'room-789')
 * };
 * 
 * await producer.send(message);
 * 
 * // Create consumer
 * const consumer = new MessageConsumer(redisClient, {
 *   consumerId: 'gateway-1',
 *   consumerGroup: 'chat-gateway-group',
 *   streams: ['room:789', 'user:456']
 * });
 * 
 * // Register handlers
 * consumer.onMessage('message:create', async (message) => {
 *   console.log('New message:', message.payload);
 * });
 * 
 * consumer.onMessagePattern('message:*', async (message) => {
 *   console.log('Any message action:', message.type);
 * });
 * 
 * // Start consuming
 * await consumer.start();
 * ```
 */
