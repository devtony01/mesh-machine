import { AppKoaContext, AppRouter } from 'types';

import { roleService } from 'resources/role';

async function handler(ctx: AppKoaContext) {
  const roles = await roleService.find({});

  ctx.body = roles;
}

export default (router: AppRouter) => {
  router.get('/', handler);
};
