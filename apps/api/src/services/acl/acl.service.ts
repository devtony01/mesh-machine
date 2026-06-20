import type { AclGrant, AclIdentity, AclRole } from 'app-types';

import aclGrantService from 'services/acl-grant/acl-grant.service';
import aclIdentityService from 'services/acl-identity/acl-identity.service';
import aclRoleService from 'services/acl-role/acl-role.service';

const createRole = async (name: string, description?: string): Promise<AclRole> =>
  aclRoleService.insertOne({
    name,
    description,
  });

const assignIdentity = async (subject: string, roleName: string): Promise<AclIdentity | null> => {
  const role = await aclRoleService.findOne({ name: roleName });

  if (!role) {
    return null;
  }

  const existing = await aclIdentityService.findOne({ subject, roleId: role._id });
  if (existing) {
    return existing;
  }

  return aclIdentityService.insertOne({
    subject,
    roleId: role._id,
  });
};

const grantAccess = async (
  aclIdentityId: string,
  object: string,
  read: boolean = false,
  write: boolean = false,
): Promise<AclGrant> =>
  aclGrantService.insertOne({
    aclIdentityId,
    object,
    read,
    write,
  });

const getSubjectAccess = async (subject: string, object: string) => {
  const identities = await aclIdentityService.find({ subject });

  if (!identities.length) {
    return {
      read: false,
      write: false,
      identities: [],
      grants: [],
    };
  }

  const identityIds = identities.map((identity) => identity._id);
  const grants = await aclGrantService.find({
    aclIdentityId: { $in: identityIds },
    object,
  });

  return {
    read: grants.some((grant) => grant.read),
    write: grants.some((grant) => grant.write),
    identities,
    grants,
  };
};

export default {
  createRole,
  assignIdentity,
  grantAccess,
  getSubjectAccess,
};
