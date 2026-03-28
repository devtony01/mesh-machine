/**
 * Generic CUD-Based Messaging System Types
 * 
 * Simple resource:action pattern where action is create/update/delete.
 * Stream routing based on from:to resource relationships.
 * 
 * Stream pattern: {from.type}:{from.id}:to:{to.type}:{to.id}
 * Examples:
 * - user:123:to:room:456
 * - user:123:to:user:789
 * - system:global:to:user:123
 */

export type MessageId = string;
export type StreamName = string;
export type ConsumerGroup = string;
export type ConsumerId = string;
export type ResourceId = string;
export type ResourceType = string;

/**
 * Basic actions for any resource
 */
export type Action = 'created' | 'updated' | 'deleted';

/**
 * Resource identifier
 */
export interface Resource {
  /** Resource type (e.g., 'message', 'user', 'room', 'file', 'notification', 'system') */
  type: ResourceType;
  
  /** Resource ID */
  id: ResourceId;
}

/**
 * Generic message envelope - works for any resource and action
 */
export interface Message<TPayload = unknown> {
  /** Unique message identifier */
  id: MessageId;
  
  /** Message type in format: resource:action (e.g., 'message:create', 'user:update') */
  type: string;
  
  /** The resource being acted upon */
  resource: Resource;
  
  /** The actual data for the action */
  payload: TPayload;
  
  /** When the message was created (Unix timestamp) */
  timestamp: number;
  
  /** Source resource (who/what initiated the action) */
  from: Resource;
  
  /** Target resource (where the action should be delivered/processed) */
  to: Resource;
  
  /** Request ID for request/response patterns */
  requestId?: string;
  
  /** Message priority (1-10, 10 = highest) */
  priority?: number;
  
  /** Time-to-live in seconds (optional) */
  ttl?: number;
  
  /** Custom metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Stream configuration for different message types
 */
export interface StreamConfig {
  /** Stream name pattern based on from:to relationship */
  streamName: string;
  
  /** Consumer group name */
  consumerGroup: string;
  
  /** Maximum stream length (for memory management) */
  maxLength?: number;
  
  /** Message TTL in seconds */
  messageTtl?: number;
  
  /** Batch size for consumer reads */
  batchSize?: number;
  
  /** Block timeout for consumer reads (ms) */
  blockTimeout?: number;
}

/**
 * Message routing configuration
 */
export interface MessageRoute {
  /** Message type pattern (supports wildcards) */
  messageType: string;
  
  /** Stream configuration */
  stream: StreamConfig;
  
  /** Whether to create consumer group automatically */
  autoCreateGroup?: boolean;
}

/**
 * Consumer configuration
 */
export interface ConsumerConfig {
  /** Unique consumer ID */
  consumerId: string;
  
  /** Consumer group to join */
  consumerGroup: string;
  
  /** Streams to consume from */
  streams: string[];
  
  /** Batch processing size */
  batchSize?: number;
  
  /** Block timeout (ms) */
  blockTimeout?: number;
  
  /** Auto-claim timeout for pending messages (ms) */
  autoClaimTimeout?: number;
}

/**
 * Message handler function type
 */
export type MessageHandler<TPayload = unknown> = (
  message: Message<TPayload>
) => Promise<void> | void;

/**
 * Message processing result
 */
export interface ProcessingResult {
  /** Whether message was processed successfully */
  success: boolean;
  
  /** Error message if processing failed */
  error?: string;
  
  /** Whether to retry the message */
  retry?: boolean;
  
  /** Delay before retry (ms) */
  retryDelay?: number;
}

/**
 * Stream statistics
 */
export interface StreamStats {
  /** Stream name */
  streamName: string;
  
  /** Total messages in stream */
  messageCount: number;
  
  /** Number of consumer groups */
  consumerGroups: number;
  
  /** Pending messages count */
  pendingMessages: number;
  
  /** Last message ID */
  lastMessageId: string;
}

export type RedisStreamEntry = [string, string[]];
export type RedisStreamReadResult = [string, RedisStreamEntry[]];
export type RedisXReadGroupResult = RedisStreamReadResult[];
export type RedisXAutoClaimResult = [string, RedisStreamEntry[], ...unknown[]];
export type RedisXInfoStreamResponse = Array<string | number>;
export type RedisXInfoGroupsResponse = Array<Array<string | number>>;
export type RedisXPendingSummary = [string | number, string, string, unknown[]];

export class MessageProcessingError extends Error {
  constructor(
    message: string,
    public readonly messageId: string,
    public readonly messageType: string,
    public readonly retryable: boolean = true
  ) {
    super(message);
    this.name = 'MessageProcessingError';
  }
}

export class StreamConfigurationError extends Error {
  constructor(message: string, public readonly streamName: string) {
    super(message);
    this.name = 'StreamConfigurationError';
  }
}

export class ResourceError extends Error {
  constructor(
    message: string,
    public readonly resource: Resource,
    public readonly operation: string
  ) {
    super(message);
    this.name = 'ResourceError';
  }
}
