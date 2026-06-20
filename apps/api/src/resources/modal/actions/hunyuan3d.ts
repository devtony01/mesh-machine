import { validateMiddleware } from 'middlewares';

import { hunyuan3DRequestSchema } from 'schemas';
import { JobStatus, JobType } from 'enums';
import { AppKoaContext, AppRouter, Hunyuan3DRequest } from 'types';

import { enqueueJob, jobService } from 'resources/job';

async function handler(ctx: AppKoaContext<Hunyuan3DRequest>) {
  const { user } = ctx.state;
  const projectId = ctx.validatedData.projectId ?? null;
  const job = await jobService.insertOne({
    userId: user._id,
    projectId,
    nodeId: null,
    path: null,
    inferenceId: null,
    type: JobType.Generate,
    pipeline: 'hunyuan3d',
    status: JobStatus.Queued,
    result: null,
    metrics: null,
    error: null,
  });

  await enqueueJob({
    jobType: JobType.Generate,
    pipeline: 'hunyuan3d',
    request: { ...ctx.validatedData, nodeId: null, path: null, jobId: job._id, userId: user._id },
  });

  ctx.body = job;
}

export default (router: AppRouter) => {
  router.post('/hunyuan3d', validateMiddleware(hunyuan3DRequestSchema), handler);
};
