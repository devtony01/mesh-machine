import { z } from 'zod';

import { validateMiddleware } from 'middlewares';
import { createAclIdentitySchema } from 'schemas';
import { AppKoaContext, AppRouter } from 'types';

import { aclIdentityService } from 'resources/acl-identity';

type ValidatedData = z.infer<typeof createAclIdentitySchema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const identity = await aclIdentityService.insertOne(ctx.validatedData);

  ctx.body = identity;
}

export default (router: AppRouter) => {
  router.post('/', validateMiddleware(createAclIdentitySchema), handler);
};
