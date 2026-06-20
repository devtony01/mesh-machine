import { z } from 'zod';

import { validateMiddleware } from 'middlewares';
import { createAclGrantSchema } from 'schemas';
import { AppKoaContext, AppRouter } from 'types';

import { aclGrantService } from 'resources/acl-grant';

type ValidatedData = z.infer<typeof createAclGrantSchema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const grant = await aclGrantService.insertOne(ctx.validatedData);

  ctx.body = grant;
}

export default (router: AppRouter) => {
  router.post('/', validateMiddleware(createAclGrantSchema), handler);
};
