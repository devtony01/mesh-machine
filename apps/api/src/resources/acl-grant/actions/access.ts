import { AppKoaContext, AppRouter } from 'types';

import { aclService } from 'services';

async function handler(ctx: AppKoaContext) {
  const { subject, object } = ctx.query;

  const access = await aclService.getSubjectAccess(subject as string, object as string);

  ctx.body = access;
}

export default (router: AppRouter) => {
  router.get('/access', handler);
};
