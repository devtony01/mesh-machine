import { z } from 'zod';

import jobService from 'resources/job/job.service';

import { validateMiddleware } from 'middlewares';

import { AppKoaContext, AppRouter } from 'types';

const schema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1).nullable().optional(),
  bookmarked: z.boolean().optional(),
});

type ValidatedData = z.infer<typeof schema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const { user } = ctx.state;
  const { id, projectId, bookmarked } = ctx.validatedData;

  const update = () => ({
    ...(projectId !== undefined ? { projectId } : {}),
    ...(bookmarked !== undefined ? { bookmarked } : {}),
  });
  const updated = await jobService.updateOne({ _id: id, userId: user._id }, update);

  ctx.assertClientError(updated, { id: 'Job not found.' });
  ctx.body = updated;
}

export default (router: AppRouter) => {
  router.patch('/:id', validateMiddleware(schema), handler);
};
