import projectService from 'resources/project/project.service';

import { validateMiddleware } from 'middlewares';

import { createProjectSchema } from 'schemas';
import { AppKoaContext, AppRouter, CreateProjectParams, ProjectStatus } from 'types';

async function handler(ctx: AppKoaContext<CreateProjectParams>) {
  const { user } = ctx.state;
  const { name, description } = ctx.validatedData;

  const project = await projectService.insertOne({
    userId: user._id,
    name,
    description: description ?? null,
    status: ProjectStatus.Active,
    latestJobId: null,
    thumbnailUrl: null,
  });

  ctx.body = project;
}

export default (router: AppRouter) => {
  router.post('/', validateMiddleware(createProjectSchema), handler);
};
