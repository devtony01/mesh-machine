import { AppKoaContext, AppRouter } from 'types';

import { rbacService } from 'services';

async function handler(ctx: AppKoaContext) {
  const { user } = ctx.state;
  const { object, action } = ctx.query;

  const allowed = await rbacService.hasPermission(user._id, object as string, action as 'read' | 'write');

  if (!allowed) {
    ctx.status = 403;
    return;
  }

  ctx.status = 200;
}

export default (router: AppRouter) => {
  router.get('/can', handler);
};
