import { z } from 'zod';

import jobService from 'resources/job/job.service';

import { validateMiddleware } from 'middlewares';

import { jobTypeSchema } from 'schemas';
import { AppKoaContext, AppRouter } from 'types';

const schema = z.object({
  projectId: z.string().optional(),
  type: jobTypeSchema.optional(),
});

type ValidatedData = z.infer<typeof schema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const { user } = ctx.state;
  const { projectId, type } = ctx.validatedData;

  const stats = await jobService.getStats({
    userId: user._id,
    projectId,
    type,
  });

  ctx.body = stats;
}

export default (router: AppRouter) => {
  router.get('/stats', validateMiddleware(schema), handler);
};
