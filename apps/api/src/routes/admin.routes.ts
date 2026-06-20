import compose from 'koa-compose';
import mount from 'koa-mount';

import { aclGrantRoutes } from 'resources/acl-grant';
import { aclIdentityRoutes } from 'resources/acl-identity';
import { aclRoleRoutes } from 'resources/acl-role';
import { permissionRoutes } from 'resources/permission';
import { roleRoutes } from 'resources/role';
import { userRoutes } from 'resources/user';

import { AppKoa } from 'types';

import adminAuth from './middlewares/admin-auth.middleware';

export default (app: AppKoa) => {
  app.use(mount('/admin/acl-grants', compose([adminAuth, aclGrantRoutes.adminRoutes])));
  app.use(mount('/admin/acl-identities', compose([adminAuth, aclIdentityRoutes.adminRoutes])));
  app.use(mount('/admin/acl-roles', compose([adminAuth, aclRoleRoutes.adminRoutes])));
  app.use(mount('/admin/permissions', compose([adminAuth, permissionRoutes.adminRoutes])));
  app.use(mount('/admin/roles', compose([adminAuth, roleRoutes.adminRoutes])));
  app.use(mount('/admin/users', compose([adminAuth, userRoutes.adminRoutes])));
};
