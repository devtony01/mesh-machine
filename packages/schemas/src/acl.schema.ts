import { z } from 'zod';

import dbSchema from './db.schema';

export const aclRoleSchema = dbSchema.extend({
  name: z.string().min(1, 'ACL role name is required'),
  description: z.string().optional(),
});

export const aclIdentitySchema = dbSchema.extend({
  subject: z.string().min(1, 'ACL identity subject is required'),
  roleId: z.string().min(1, 'ACL identity role ID is required'),
});

export const aclGrantSchema = dbSchema.extend({
  aclIdentityId: z.string().min(1, 'ACL grant identity ID is required'),
  object: z.string().min(1, 'ACL grant object is required'),
  read: z.boolean().default(false),
  write: z.boolean().default(false),
});

export const createAclRoleSchema = aclRoleSchema.pick({
  name: true,
  description: true,
});

export const createAclIdentitySchema = aclIdentitySchema.pick({
  subject: true,
  roleId: true,
});

export const createAclGrantSchema = aclGrantSchema.pick({
  aclIdentityId: true,
  object: true,
  read: true,
  write: true,
});

export const updateAclRoleSchema = createAclRoleSchema;

export const updateAclIdentitySchema = createAclIdentitySchema;

export const updateAclGrantSchema = createAclGrantSchema;
