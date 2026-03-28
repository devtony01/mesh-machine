import { paddleService } from 'services';

import config from 'config';

import logger from 'logger';

import { AppKoaContext, AppRouter } from 'types';

async function handler(ctx: AppKoaContext) {
  try {
    const products = await paddleService.products.list({
      include: ['prices'],
    }).next();

    ctx.body = products;
  } catch (error) {
    if (config.APP_ENV === 'development') {
      logger.warn('[Paddle] list products failed in development, returning empty list', error);
      ctx.body = [];
      return;
    }

    logger.error('[Paddle] list products failed', error);
    ctx.throw(502, { clientErrors: { billing: 'Billing products are temporarily unavailable.' } });
  }
}

export default (router: AppRouter) => {
  router.get('/products', handler);
};
