import { AppKoaContext, AppRouter } from 'types';

import { aclGrantService } from 'resources/acl-grant';

async function handler(ctx: AppKoaContext) {
  const { id } = ctx.params;

  await aclGrantService.deleteOne({ _id: id });
  ctx.status = 204;
}

export default (router: AppRouter) => {
  router.delete('/:id', handler);
};
