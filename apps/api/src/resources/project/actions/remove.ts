import { z } from 'zod';

import projectService from 'resources/project/project.service';

import { validateMiddleware } from 'middlewares';

import { AppKoaContext, AppRouter } from 'types';

const schema = z.object({
  id: z.string().min(1),
});

type ValidatedData = z.infer<typeof schema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const { id } = ctx.validatedData;
  const { user } = ctx.state;

  const removed = await projectService.deleteOne({ _id: id, userId: user._id });

  ctx.assertClientError(removed, { project: 'Project not found.' });

  ctx.body = removed;
}

export default (router: AppRouter) => {
  router.delete('/:id', validateMiddleware(schema), handler);
};
