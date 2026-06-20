import db from 'db';

import { DATABASE_DOCUMENTS } from 'app-constants';
import { aclRoleSchema } from 'schemas';
import type { AclRole } from 'app-types';

const service = db.createService<AclRole>(DATABASE_DOCUMENTS.ACL_ROLES, {
  schemaValidator: (obj) => aclRoleSchema.parseAsync(obj),
});

service.createIndex({ name: 1 }, { unique: true });

export default service;
