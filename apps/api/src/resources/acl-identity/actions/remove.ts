import { AppKoaContext, AppRouter } from 'types';

import { aclIdentityService } from 'resources/acl-identity';

async function handler(ctx: AppKoaContext) {
  const { id } = ctx.params;

  await aclIdentityService.deleteOne({ _id: id });
  ctx.status = 204;
}

export default (router: AppRouter) => {
  router.delete('/:id', handler);
};
