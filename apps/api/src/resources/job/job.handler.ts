import { eventBus, InMemoryEvent } from '@paralect/node-mongo';
import ioEmitter from 'io-emitter';
import logger from 'logger';

import { DATABASE_DOCUMENTS } from 'app-constants';
import type { Job } from 'types';

eventBus.on(`${DATABASE_DOCUMENTS.JOBS}.updated`, (data: InMemoryEvent<Job>) => {
  try {
    const job = data.doc;
    ioEmitter.publishToUser(job.userId, 'jobs:updated', job);
  } catch (error) {
    logger.error(`${DATABASE_DOCUMENTS.JOBS}.updated handler error: ${error}`);
  }
});
