import { z } from 'zod';

import { validateMiddleware } from 'middlewares';
import { updateRbacRoleSchema } from 'schemas';
import { AppKoaContext, AppRouter } from 'types';

import { roleService } from 'resources/role';

type ValidatedData = z.infer<typeof updateRbacRoleSchema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const { id } = ctx.params;
  const role = await roleService.updateOne({ _id: id }, () => ctx.validatedData);

  ctx.body = role;
}

export default (router: AppRouter) => {
  router.put('/:id', validateMiddleware(updateRbacRoleSchema), handler);
};
