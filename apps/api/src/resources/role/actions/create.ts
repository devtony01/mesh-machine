import { z } from 'zod';

import { validateMiddleware } from 'middlewares';
import { createRbacRoleSchema } from 'schemas';
import { AppKoaContext, AppRouter } from 'types';

import { roleService } from 'resources/role';

type ValidatedData = z.infer<typeof createRbacRoleSchema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const role = await roleService.insertOne(ctx.validatedData);

  ctx.body = role;
}

export default (router: AppRouter) => {
  router.post('/', validateMiddleware(createRbacRoleSchema), handler);
};
