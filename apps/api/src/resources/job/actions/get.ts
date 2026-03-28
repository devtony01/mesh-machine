import { z } from 'zod';

import jobService from 'resources/job/job.service';

import { validateMiddleware } from 'middlewares';

import { AppKoaContext, AppRouter } from 'types';

const schema = z.object({
  id: z.string().min(1),
});

type ValidatedData = z.infer<typeof schema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const { user } = ctx.state;
  const { id } = ctx.validatedData;

  const job = await jobService.findOne({ userId: user._id, _id: id });
  ctx.assertClientError(job, { id: 'Job not found.' });
  ctx.body = job;
}

export default (router: AppRouter) => {
  router.get('/:id', validateMiddleware(schema), handler);
};
