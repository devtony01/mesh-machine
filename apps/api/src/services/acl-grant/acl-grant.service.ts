import db from 'db';

import { DATABASE_DOCUMENTS } from 'app-constants';
import { aclGrantSchema } from 'schemas';
import type { AclGrant } from 'app-types';

const service = db.createService<AclGrant>(DATABASE_DOCUMENTS.ACL_GRANTS, {
  schemaValidator: (obj) => aclGrantSchema.parseAsync(obj),
});

service.createIndex({ aclIdentityId: 1, object: 1 }, { unique: true });

export default service;
