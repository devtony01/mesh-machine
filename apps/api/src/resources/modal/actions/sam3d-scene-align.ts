import { validateMiddleware } from 'middlewares';

import { sam3DSceneAlignRequestSchema } from 'schemas';
import { JobStatus, JobType } from 'enums';
import { AppKoaContext, AppRouter, Sam3DSceneAlignRequest } from 'types';

import { enqueueJob, jobService } from 'resources/job';

async function handler(ctx: AppKoaContext<Sam3DSceneAlignRequest>) {
  const { user } = ctx.state;
  const job = await jobService.insertOne({
    userId: user._id,
    projectId: ctx.validatedData.projectId ?? null,
    inferenceId: null,
    type: JobType.Generate,
    pipeline: 'sam3d-scene-align',
    status: JobStatus.Queued,
    result: null,
    metrics: null,
    error: null,
  });

  await enqueueJob({
    jobType: JobType.Generate,
    pipeline: 'sam3d-scene-align',
    request: { ...ctx.validatedData, jobId: job._id, userId: user._id },
  });

  ctx.body = job;
}

export default (router: AppRouter) => {
  router.post('/sam3d-scene-align', validateMiddleware(sam3DSceneAlignRequestSchema), handler);
};
