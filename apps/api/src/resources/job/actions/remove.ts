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

  const updated = await jobService.updateOne({ _id: id, userId: user._id }, () => ({ deletedOn: new Date() }));
  ctx.assertClientError(updated, { id: 'Job not found.' });
  ctx.body = { deleted: true };
}

export default (router: AppRouter) => {
  router.delete('/:id', validateMiddleware(schema), handler);
};
