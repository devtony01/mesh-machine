import z from 'zod';

import { validateMiddleware } from 'middlewares';
import { paddleService } from 'services';

import config from 'config';

import logger from 'logger';

import { AppKoaContext, AppRouter } from 'types';

const schema = z.object({
  id: z.string().min(1),
});

type ValidatedData = z.infer<typeof schema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const { id } = ctx.validatedData;

  try {
    const price = await paddleService.prices.get(id);
    ctx.body = price;
  } catch (error) {
    if (config.APP_ENV === 'development') {
      logger.warn(`[Paddle] get price failed in development for id ${id}`, error);
      ctx.body = null;
      return;
    }

    logger.error(`[Paddle] get price failed for id ${id}`, error);
    ctx.throw(502, { clientErrors: { billing: 'Billing price details are temporarily unavailable.' } });
  }
}

export default (router: AppRouter) => {
  router.get('/prices/:id', validateMiddleware(schema), handler);
};
