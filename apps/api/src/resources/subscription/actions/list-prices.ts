import { ListPriceQueryParameters, Price } from '@paddle/paddle-node-sdk';

import { validateMiddleware } from 'middlewares';
import { paddleService } from 'services';

import config from 'config';

import logger from 'logger';

import { paddleListPriceQueryParametersSchema } from 'schemas';
import { AppKoaContext, AppRouter, PaddleListPriceQueryParameters } from 'types';

async function handler(ctx: AppKoaContext<PaddleListPriceQueryParameters>) {
  try {
    const params = ctx.validatedData as ListPriceQueryParameters;
    const prices: Price[] = await paddleService.prices.list(params).next();

    ctx.body = prices;
  } catch (error) {
    if (config.APP_ENV === 'development') {
      logger.warn('[Paddle] list prices failed in development, returning empty list', error);
      ctx.body = [];
      return;
    }

    logger.error('[Paddle] list prices failed', error);
    ctx.throw(502, { clientErrors: { billing: 'Billing prices are temporarily unavailable.' } });
  }
}

export default (router: AppRouter) => {
  router.get('/prices', validateMiddleware(paddleListPriceQueryParametersSchema), handler);
};
