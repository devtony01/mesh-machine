import { z } from 'zod';
import dbSchema from './db.schema';

export const rbacActionSchema = z.enum(['read', 'write']);

export const rbacRoleSchema = dbSchema.extend({
  name: z.string().min(1, 'RBAC role name is required'),
  description: z.string().optional(),
});

export const rbacPermissionSchema = dbSchema.extend({
  roleId: z.string().min(1, 'RBAC permission role ID is required'),
  object: z.string().min(1, 'RBAC permission object is required'),
  read: z.boolean().default(false),
  write: z.boolean().default(false),
});

export const rbacUserBindingSchema = dbSchema.extend({
  userId: z.string().min(1, 'RBAC user ID is required'),
  roleId: z.string().min(1, 'RBAC role ID is required'),
});

export const createRbacRoleSchema = rbacRoleSchema.pick({
  name: true,
  description: true,
});

export const createRbacPermissionSchema = rbacPermissionSchema.pick({
  roleId: true,
  object: true,
  read: true,
  write: true,
});

export const updateRbacRoleSchema = createRbacRoleSchema;

export const updateRbacPermissionSchema = createRbacPermissionSchema;
