import { validateMiddleware } from 'middlewares';

import { convertRequestSchema } from 'schemas';
import { JobStatus, JobType } from 'enums';
import { AppKoaContext, AppRouter, ConvertRequest } from 'types';

import { enqueueJob, jobService } from 'resources/job';

async function handler(ctx: AppKoaContext<ConvertRequest>) {
  const { user } = ctx.state;
  const job = await jobService.insertOne({
    userId: user._id,
    projectId: ctx.validatedData.projectId ?? null,
    inferenceId: null,
    type: JobType.Convert,
    pipeline: 'convert',
    status: JobStatus.Queued,
    result: null,
    metrics: null,
    error: null,
  });

  await enqueueJob({
    jobType: JobType.Convert,
    pipeline: 'convert',
    request: { ...ctx.validatedData, jobId: job._id, userId: user._id },
  });

  ctx.body = job;
}

export default (router: AppRouter) => {
  router.post('/convert', validateMiddleware(convertRequestSchema), handler);
};
