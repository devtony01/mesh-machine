import { AppKoaContext, AppRouter } from 'types';

import { aclRoleService } from 'resources/acl-role';

async function handler(ctx: AppKoaContext) {
  const roles = await aclRoleService.find({});

  ctx.body = roles;
}

export default (router: AppRouter) => {
  router.get('/', handler);
};
