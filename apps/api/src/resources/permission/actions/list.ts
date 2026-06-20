import { AppKoaContext, AppRouter } from 'types';

import { permissionService } from 'resources/permission';

async function handler(ctx: AppKoaContext) {
  const permissions = await permissionService.find({});

  ctx.body = permissions;
}

export default (router: AppRouter) => {
  router.get('/', handler);
};
