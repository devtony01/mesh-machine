import { AppKoaContext, AppRouter } from 'types';

import { permissionService } from 'resources/permission';

async function handler(ctx: AppKoaContext) {
  const { id } = ctx.params;

  await permissionService.deleteOne({ _id: id });
  ctx.status = 204;
}

export default (router: AppRouter) => {
  router.delete('/:id', handler);
};
