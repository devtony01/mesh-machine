/**
 * Streams-based Emitter (API → Consumer)
 * 
 * Used by API services to publish messages to Redis Streams.
 * Consumers will pick up these messages and forward to Socket.io clients.
 */

import crypto from 'node:crypto';

import { Message, createResource, Action } from 'services/messaging/types';

import { enqueueStreamMessage } from 'services/messaging/stream-queue';
import logger from 'logger';

const parseEventName = (eventName: string): { resource: string; action: Action } => {
  const [resource, action] = eventName.split(':');
  return { resource, action: action as Action };
};

const publish = (streamName: string, targetType: string, targetId: string, eventName: string, data: unknown) => {
  logger.debug(`[Streams] Published [${eventName}] event to ${targetType}:${targetId}, the data is:`);
  logger.debug(data);

  const messageId = crypto.randomUUID();
  const { resource, action } = parseEventName(eventName);
  
  const message: Message = {
    id: messageId,
    type: `${resource}:${action}`,
    resource: createResource(resource, messageId),
    payload: {
      eventName,
      data,
    },
    timestamp: Date.now(),
    from: createResource(resource, messageId),
    to: createResource(targetType, targetId),
  };

  enqueueStreamMessage({ streamName, message });
};

export default {
  publish,
  publishToRoom: (streamName: string, roomId: string, eventName: string, data: unknown): void => {
    publish(streamName, 'room', roomId, eventName, data);
  },
};
