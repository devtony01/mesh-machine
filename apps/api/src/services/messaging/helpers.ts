import type { Action, Resource, ResourceId, ResourceType } from './types';

/**
 * Generate stream name based on from:to resource relationship.
 * Pattern: {from.type}:{from.id}:to:{to.type}:{to.id}
 */
export function generateStreamName(from: Resource, to: Resource): string {
  return `${from.type}:${from.id}:to:${to.type}:${to.id}`;
}

/**
 * Generate simplified stream name (just target resource).
 * Pattern: {to.type}:{to.id}
 */
export function generateSimpleStreamName(to: Resource): string {
  return `${to.type}:${to.id}`;
}

/**
 * Create a resource identifier.
 */
export function createResource(type: ResourceType, id: ResourceId): Resource {
  return { type, id };
}

/**
 * Create a message type from resource and action.
 */
export function createMessageType(resource: string, action: Action): string {
  return `${resource}:${action}`;
}

/**
 * Parse message type into components.
 */
export function parseMessageType(messageType: string): { resource: string; action: string } {
  const [resource, action] = messageType.split(':');
  return { resource, action };
}

/**
 * Check if a message type matches a pattern.
 */
export function matchesMessageType(messageType: string, pattern: string): boolean {
  const regexPattern = pattern.replace(/\*/g, '.*');
  const regex = new RegExp(`^${regexPattern}$`);
  return regex.test(messageType);
}

/**
 * Parse stream name to extract from/to resources.
 */
export function parseStreamName(streamName: string): { from?: Resource; to?: Resource } {
  const fullMatch = streamName.match(/^(\w+):([^:]+):to:(\w+):([^:]+)$/);
  if (fullMatch) {
    return {
      from: createResource(fullMatch[1], fullMatch[2]),
      to: createResource(fullMatch[3], fullMatch[4]),
    };
  }

  const simpleMatch = streamName.match(/^(\w+):([^:]+)$/);
  if (simpleMatch) {
    return {
      to: createResource(simpleMatch[1], simpleMatch[2]),
    };
  }

  return {};
}
