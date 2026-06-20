import { AppKoaContext, AppRouter } from 'types';

import { aclRoleService } from 'resources/acl-role';

async function handler(ctx: AppKoaContext) {
  const { id } = ctx.params;

  await aclRoleService.deleteOne({ _id: id });
  ctx.status = 204;
}

export default (router: AppRouter) => {
  router.delete('/:id', handler);
};
