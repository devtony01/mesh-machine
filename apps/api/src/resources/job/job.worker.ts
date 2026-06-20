import config from 'config';
import logger from 'logger';

import { JobType } from 'enums';
import { createQueue, createWorker } from 'services/queue/bullmq-client';

import { runJobWorkflow } from './job.workflow';

type JobIdentity = {
  jobId: string;
};

export type JobPayload<T extends JobIdentity> = {
  jobType: JobType;
  pipeline: string;
  request: T;
};

type QueueJobOptions = {
  attempts?: number;
  backoff?: {
    type: 'exponential';
    delay: number;
  };
  removeOnComplete?: number;
  removeOnFail?: number;
};

const defaultQueueJobOptions: QueueJobOptions = {
  attempts: 3,
  backoff: {
    type: 'exponential',
    delay: 5000,
  },
  removeOnComplete: 1000,
  removeOnFail: 1000,
};

const buildQueueName = (name: string) => `${name}-${config.APP_ENV}`;
const queueName = buildQueueName('jobs');
const jobName = 'job';
let queue = createQueue(queueName); 

export const enqueueJob = async <T extends JobIdentity>(
  payload: JobPayload<T>,
  options: QueueJobOptions = defaultQueueJobOptions,
) => {
  await queue.add(jobName, payload, options);
};

export const startJobWorker = () => { // todo: pass in function to run
  if (!config.REDIS_URI) return null;

  const worker = createWorker<JobPayload<unknown>>(
    queueName,
    async (job) => {
      await runJobWorkflow(job.data);
    },
    { concurrency: 2 },
  );

  worker.on('completed', (job) => {
    logger.info('[Jobs Worker] Job completed', { id: job.id });
  });

  worker.on('failed', (job, error) => {
    logger.error('[Jobs Worker] Job failed', {
      id: job?.id,
      error: error?.message || String(error),
    });
  });

  return worker;
};

startJobWorker();

// todo: 
// move generic worker, enqueue job function to root: src/, for general use
// use signature:
//  Job {
//       subject: project id
//       object: payload - type 'any'
// }

// call startJobWorker from modal 