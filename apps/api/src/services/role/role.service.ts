import db from 'db';

import { DATABASE_DOCUMENTS } from 'app-constants';
import { rbacRoleSchema } from 'schemas';
import type { RbacRole } from 'app-types';

const service = db.createService<RbacRole>(DATABASE_DOCUMENTS.RBAC_ROLES, {
  schemaValidator: (obj) => rbacRoleSchema.parseAsync(obj),
});

service.createIndex({ name: 1 }, { unique: true });

export default service;
