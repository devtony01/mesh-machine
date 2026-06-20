import { z } from 'zod';

import { validateMiddleware } from 'middlewares';
import { updateAclRoleSchema } from 'schemas';
import { AppKoaContext, AppRouter } from 'types';

import { aclRoleService } from 'resources/acl-role';

type ValidatedData = z.infer<typeof updateAclRoleSchema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const { id } = ctx.params;
  const aclRole = await aclRoleService.updateOne({ _id: id }, () => ctx.validatedData);

  ctx.body = aclRole;
}

export default (router: AppRouter) => {
  router.put('/:id', validateMiddleware(updateAclRoleSchema), handler);
};
