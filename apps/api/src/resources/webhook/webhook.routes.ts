import { AppRouter } from 'types';

import paddleWebhook from './actions/paddle';

const router = new AppRouter();

paddleWebhook(router);

const webhookRoutes = {
  publicRoutes: router.routes(),
};

export default webhookRoutes;
