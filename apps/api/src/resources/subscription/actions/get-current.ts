import { Subscription } from '@paddle/paddle-node-sdk';

import { paddleService } from 'services';

import { AppKoaContext, AppRouter, Next } from 'types';

async function validator(ctx: AppKoaContext, next: Next) {
  const { user } = ctx.state;

  if (!user.subscription) {
    ctx.body = null;
    return;
  }

  await next();
}

async function handler(ctx: AppKoaContext) {
  const { user } = ctx.state;
  const subscriptionId = user.subscription?.id;

  ctx.assertClientError(subscriptionId, { subscription: 'No active subscription.' });

  const subscription: Subscription = await paddleService.subscriptions.get(subscriptionId, {
    include: ['next_transaction'],
  });

  ctx.body = subscription
}

export default (router: AppRouter) => {
  router.get('/current', validator, handler);
};
