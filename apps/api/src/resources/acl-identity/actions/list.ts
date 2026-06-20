import { AppKoaContext, AppRouter } from 'types';

import { aclIdentityService } from 'resources/acl-identity';

async function handler(ctx: AppKoaContext) {
  const identities = await aclIdentityService.find({});

  ctx.body = identities;
}

export default (router: AppRouter) => {
  router.get('/', handler);
};
