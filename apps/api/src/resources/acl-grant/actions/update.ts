import { z } from 'zod';

import { validateMiddleware } from 'middlewares';
import { updateAclGrantSchema } from 'schemas';
import { AppKoaContext, AppRouter } from 'types';

import { aclGrantService } from 'resources/acl-grant';

type ValidatedData = z.infer<typeof updateAclGrantSchema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const { id } = ctx.params;
  const grant = await aclGrantService.updateOne({ _id: id }, () => ctx.validatedData);

  ctx.body = grant;
}

export default (router: AppRouter) => {
  router.put('/:id', validateMiddleware(updateAclGrantSchema), handler);
};
