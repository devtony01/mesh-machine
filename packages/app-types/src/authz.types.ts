export type RbacRole = {
  _id: string;
  name: string;
  description?: string;
  createdOn?: Date;
  updatedOn?: Date;
  deletedOn?: Date | null;
};

export type RbacPermission = {
  _id: string;
  roleId: string;
  object: string;
  read: boolean;
  write: boolean;
  createdOn?: Date;
  updatedOn?: Date;
  deletedOn?: Date | null;
};

export type AclRole = {
  _id: string;
  name: string;
  description?: string;
  createdOn?: Date;
  updatedOn?: Date;
  deletedOn?: Date | null;
};

export type AclIdentity = {
  _id: string;
  subject: string;
  roleId: string;
  createdOn?: Date;
  updatedOn?: Date;
  deletedOn?: Date | null;
};

export type AclGrant = {
  _id: string;
  aclIdentityId: string;
  object: string;
  read: boolean;
  write: boolean;
  createdOn?: Date;
  updatedOn?: Date;
  deletedOn?: Date | null;
};
