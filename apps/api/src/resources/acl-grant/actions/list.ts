import { AppKoaContext, AppRouter } from 'types';

import { aclGrantService } from 'resources/acl-grant';

async function handler(ctx: AppKoaContext) {
  const grants = await aclGrantService.find({});

  ctx.body = grants;
}

export default (router: AppRouter) => {
  router.get('/', handler);
};
