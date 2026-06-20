import { validateMiddleware } from 'middlewares';

import { puppeteerRequestSchema } from 'schemas';
import { JobStatus, JobType } from 'enums';
import { AppKoaContext, AppRouter, PuppeteerRequest } from 'types';

import { enqueueJob, jobService } from 'resources/job';

async function handler(ctx: AppKoaContext<PuppeteerRequest>) {
  const { user } = ctx.state;
  const projectId = ctx.validatedData.projectId ?? null;
  const job = await jobService.insertOne({
    userId: user._id,
    projectId,
    nodeId: null,
    path: null,
    inferenceId: null,
    type: JobType.Rig,
    pipeline: 'puppeteer',
    status: JobStatus.Queued,
    result: null,
    metrics: null,
    error: null,
  });

  await enqueueJob({
    jobType: JobType.Rig,
    pipeline: 'puppeteer',
    request: { ...ctx.validatedData, nodeId: null, path: null, jobId: job._id, userId: user._id },
  });

  ctx.body = job;
}

export default (router: AppRouter) => {
  router.post('/puppeteer', validateMiddleware(puppeteerRequestSchema), handler);
};
