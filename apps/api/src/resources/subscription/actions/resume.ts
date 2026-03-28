import { paddleService } from 'services';

import { AppKoaContext, AppRouter } from 'types';

async function handler(ctx: AppKoaContext) {
  const { user } = ctx.state;

  const subscription = user.subscription;
  ctx.assertClientError(subscription?.id, {
    subscription: 'No active subscription to resume.',
  });

  await paddleService.subscriptions.resume(subscription.id, {
    effectiveFrom: 'next_billing_period',
  });

  ctx.status = 204;
}

export default (router: AppRouter) => {
  router.post('/resume', handler);
};
