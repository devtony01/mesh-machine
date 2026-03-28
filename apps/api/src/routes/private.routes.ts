import compose from 'koa-compose';
import mount from 'koa-mount';

import { accountRoutes } from 'resources/account';
import { jobRoutes } from 'resources/job';
import { modalRoutes } from 'resources/modal';
import { projectRoutes } from 'resources/project';
import { subscriptionRoutes } from 'resources/subscription';
import { userRoutes } from 'resources/user';

import { AppKoa } from 'types';

import auth from './middlewares/auth.middleware';

export default (app: AppKoa) => {
  app.use(mount('/account', compose([auth, accountRoutes.privateRoutes])));
  app.use(mount('/jobs', compose([auth, jobRoutes.privateRoutes])));
  app.use(mount('/modal', compose([auth, modalRoutes.privateRoutes])));
  app.use(mount('/projects', compose([auth, projectRoutes.privateRoutes])));
  app.use(mount('/subscriptions', compose([auth, subscriptionRoutes.privateRoutes])));
  app.use(mount('/users', compose([auth, userRoutes.privateRoutes])));
};
