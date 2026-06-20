import { z } from 'zod';

import { validateMiddleware } from 'middlewares';
import { createAclRoleSchema } from 'schemas';
import { AppKoaContext, AppRouter } from 'types';

import { aclRoleService } from 'resources/acl-role';

type ValidatedData = z.infer<typeof createAclRoleSchema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const aclRole = await aclRoleService.insertOne(ctx.validatedData);

  ctx.body = aclRole;
}

export default (router: AppRouter) => {
  router.post('/', validateMiddleware(createAclRoleSchema), handler);
};
