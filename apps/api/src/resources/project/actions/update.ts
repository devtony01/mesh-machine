import { z } from 'zod';

import projectService from 'resources/project/project.service';

import { validateMiddleware } from 'middlewares';

import { updateProjectSchema } from 'schemas';
import { AppKoaContext, AppRouter } from 'types';

const schema = updateProjectSchema.extend({
  id: z.string().min(1),
});

type ValidatedData = z.infer<typeof schema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const { id, name, description } = ctx.validatedData;
  const { user } = ctx.state;

  const updated = await projectService.updateOne({ _id: id, userId: user._id }, () => ({
    ...(name !== undefined && { name }),
    ...(description !== undefined && { description: description ?? null }),
  }));

  ctx.assertClientError(updated, { project: 'Project not found.' });

  ctx.body = updated;
}

export default (router: AppRouter) => {
  router.patch('/:id', validateMiddleware(schema), handler);
};
