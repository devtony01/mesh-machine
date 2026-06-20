import db from 'db';

import { DATABASE_DOCUMENTS } from 'app-constants';
import { rbacPermissionSchema } from 'schemas';
import type { RbacPermission } from 'app-types';

const service = db.createService<RbacPermission>(DATABASE_DOCUMENTS.RBAC_PERMISSIONS, {
  schemaValidator: (obj) => rbacPermissionSchema.parseAsync(obj),
});

service.createIndex({ roleId: 1, object: 1 }, { unique: true });

export default service;
