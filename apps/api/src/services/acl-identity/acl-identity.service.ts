import db from 'db';

import { DATABASE_DOCUMENTS } from 'app-constants';
import { aclIdentitySchema } from 'schemas';
import type { AclIdentity } from 'app-types';

const service = db.createService<AclIdentity>(DATABASE_DOCUMENTS.ACL_IDENTITIES, {
  schemaValidator: (obj) => aclIdentitySchema.parseAsync(obj),
});

service.createIndex({ subject: 1, roleId: 1 }, { unique: true });

export default service;
