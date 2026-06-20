import { z } from 'zod';

import { validateMiddleware } from 'middlewares';
import { updateAclIdentitySchema } from 'schemas';
import { AppKoaContext, AppRouter } from 'types';

import { aclIdentityService } from 'resources/acl-identity';

type ValidatedData = z.infer<typeof updateAclIdentitySchema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const { id } = ctx.params;
  const identity = await aclIdentityService.updateOne({ _id: id }, () => ctx.validatedData);

  ctx.body = identity;
}

export default (router: AppRouter) => {
  router.put('/:id', validateMiddleware(updateAclIdentitySchema), handler);
};
