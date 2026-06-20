import { AppKoaContext, AppRouter } from 'types';

import { roleService } from 'resources/role';

async function handler(ctx: AppKoaContext) {
  const { id } = ctx.params;

  await roleService.deleteOne({ _id: id });
  ctx.status = 204;
}

export default (router: AppRouter) => {
  router.delete('/:id', handler);
};
