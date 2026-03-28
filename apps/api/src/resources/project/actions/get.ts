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

  const project = await projectService.findOne({ _id: id, userId: user._id });

  ctx.assertClientError(project, { project: 'Project not found.' });

  ctx.body = project;
}

export default (router: AppRouter) => {
  router.get('/:id', validateMiddleware(schema), handler);
};
