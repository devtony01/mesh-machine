import type { RbacPermission, RbacRole } from 'app-types';

import permissionService from 'services/permission/permission.service';
import roleService from 'services/role/role.service';
import { userService } from 'resources/user';

const hasPermission = async (userId: string, object: string, action: 'read' | 'write'): Promise<boolean> => {
  const user = await userService.findOne({ _id: userId });

  if (!user?.role_id) {
    return false;
  }

  const permission = await permissionService.findOne({
    roleId: user.role_id,
    object,
  });

  if (!permission) {
    return false;
  }

  return action === 'read' ? permission.read : permission.write;
};

const assignRole = async (userId: string, roleName: string): Promise<boolean> => {
  const role = await roleService.findOne({ name: roleName });

  if (!role) {
    return false;
  }

  await userService.updateOne({ _id: userId }, () => ({ role_id: role._id }));

  return true;
};

const revokeRole = async (userId: string): Promise<boolean> => {
  await userService.updateOne({ _id: userId }, () => ({ role_id: null }));
  return true;
};

const definePermission = async (
  roleId: string,
  object: string,
  read: boolean = false,
  write: boolean = false,
): Promise<RbacPermission> =>
  permissionService.insertOne({
    roleId,
    object,
    read,
    write,
  });

const createRole = async (name: string, description?: string): Promise<RbacRole> =>
  roleService.insertOne({
    name,
    description,
  });

export default {
  hasPermission,
  assignRole,
  revokeRole,
  definePermission,
  createRole,
};
