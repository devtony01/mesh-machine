import db from 'db';

import { DATABASE_DOCUMENTS } from 'app-constants';
import { projectSchema } from 'schemas';
import { Project } from 'types';

const service = db.createService<Project>(DATABASE_DOCUMENTS.PROJECTS, {
  schemaValidator: (obj) => projectSchema.parseAsync(obj),
  escapeRegExp: true,
});

service.createIndex({ userId: 1, createdOn: -1 });

export default Object.assign(service, {});
