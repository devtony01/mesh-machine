import path from 'node:path';

import { JuiceFSClient } from 'juicefs-node';
import type {
  JuiceFSAclEntry,
  JuiceFSAclPermission,
  JuiceFSAclScope,
  JuiceFSListDirOptions,
  JuiceFSStat,
  JuiceFSTimes,
} from 'juicefs-node';

import config from 'config';

// Algorithm:
// 1. Read JuiceFS bootstrap settings from the API configuration.
// 2. Lazily construct one shared `JuiceFSClient` for the API process.
// 3. Expose filesystem operations in service-style functions for app code.
// 4. Provide user-root bootstrap helpers that match the agreed integration model.
// 5. Provide ACL helpers that let higher layers express sharing without touching wire formats.
//
// First principles:
// - The API should own policy and path resolution while `juicefs-node` owns the ABI.
// - User creation is the right bootstrap point for filesystem home directories.
// - ACL mutation belongs in one service layer so sharing logic is not duplicated across routes.
//
// Reductive:
// - Do not reintroduce a DB-backed filesystem tree.
// - Do not make routes construct raw JuiceFS clients on demand.
// - Do not make routes understand ACL payload encoding.
//
// Inductive:
// - We need one memoized client.
// - We need root-path conventions for users.
// - We need direct wrappers for stat/listdir/mkdir/rename/delete.
// - We need ACL inspection and mutation helpers.
//
// Deductive:
// - If `web -> api -> juicefs-node -> JuiceFS` is the chosen architecture,
//   then the API needs one filesystem service that owns the package boundary.

/**
 * How:
 * The service reads all JuiceFS-specific environment variables from the shared
 * API config module and keeps them in one local object.
 *
 * What:
 * The normalized JuiceFS service bootstrap settings.
 *
 * Why:
 * Keeping configuration resolution in one place prevents every service method
 * from re-reading environment variables or duplicating fallback logic.
 */
// One local object keeps the JuiceFS bootstrap inputs stable and explicit.
const juicefsConfig = {
  // The logical JuiceFS volume name must be supplied by the environment.
  volume: config.JUICEFS_VOLUME,
  // The metadata backend connection string points the SDK at the right filesystem state.
  meta: config.JUICEFS_META,
  // The packaged `libjfs` binary is loaded through this explicit path.
  libraryPath: config.JUICEFS_LIBRARY_PATH,
  // User roots live under one configurable prefix so paths stay conventional.
  rootPrefix: config.JUICEFS_ROOT_PREFIX,
  // Optional identity overrides let the API process present a stable filesystem identity.
  identityUser: config.JUICEFS_IDENTITY_USER,
  identityGroup: config.JUICEFS_IDENTITY_GROUP,
  // Superuser overrides are optional and fall back to the package defaults when omitted.
  superuser: config.JUICEFS_SUPERUSER,
  supergroup: config.JUICEFS_SUPERGROUP,
};

// The API process should share one JuiceFS client instead of creating a new one per request.
let client: JuiceFSClient | null = null;

/**
 * How:
 * The helper verifies that the minimum JuiceFS configuration exists before the
 * API tries to construct a shared native client.
 *
 * What:
 * The filesystem-service configuration guard.
 *
 * Why:
 * Missing volume, metadata, or library settings are fatal bootstrap errors and
 * should fail fast with a precise message.
 */
// JuiceFS client construction is invalid without these three required settings.
const assertConfigured = () => {
  // The logical filesystem name is required by `jfs_init`.
  if (!juicefsConfig.volume) {
    throw new Error('JUICEFS_VOLUME is required for filesystemService');
  }
  // The metadata backend is required so the client knows which JuiceFS volume to open.
  if (!juicefsConfig.meta) {
    throw new Error('JUICEFS_META is required for filesystemService');
  }
  // The API must know where the packaged native library lives.
  if (!juicefsConfig.libraryPath) {
    throw new Error('JUICEFS_LIBRARY_PATH is required for filesystemService');
  }
};

/**
 * How:
 * The helper joins path segments using POSIX separators, strips duplicate
 * slashes, and ensures the result is rooted.
 *
 * What:
 * The internal JuiceFS path normalizer.
 *
 * Why:
 * App code should not have to reason about trailing slashes or platform path
 * separators when constructing logical JuiceFS paths.
 */
// JuiceFS paths should always be normalized in POSIX form, regardless of host OS.
const normalizePath = (...parts: string[]) => {
  // Join the incoming parts using POSIX rules so the path format is stable.
  const joined = path.posix.join(...parts);
  // Ensure every service path stays absolute from the JuiceFS root.
  return joined.startsWith('/') ? joined : `/${joined}`;
};

/**
 * How:
 * The helper lazily constructs one `JuiceFSClient` and caches it for later
 * callers. Subsequent service methods reuse the same native session.
 *
 * What:
 * The memoized API-side JuiceFS client accessor.
 *
 * Why:
 * The native SDK owns a real handle, so the API process should reuse it rather
 * than thrashing through repeated init/term cycles.
 */
// This is the single package boundary from API code into `juicefs-node`.
const getClient = () => {
  // Reuse the existing shared client when one is already open.
  if (client) {
    return client;
  }

  // Fail fast if the service is not configured.
  assertConfigured();

  // Construct one shared client using the packaged native library and metadata backend.
  client = new JuiceFSClient(juicefsConfig.volume!, {
    meta: juicefsConfig.meta!,
    libraryPath: juicefsConfig.libraryPath!,
    // Forward only the identity fields that were explicitly configured.
    identity: {
      user: juicefsConfig.identityUser,
      group: juicefsConfig.identityGroup,
      superuser: juicefsConfig.superuser,
      supergroup: juicefsConfig.supergroup,
    },
  });

  return client;
};

/**
 * How:
 * The helper turns a user id into the canonical private root path agreed for
 * the filesystem integration.
 *
 * What:
 * The user-root path convention.
 *
 * Why:
 * The API needs one stable rule for where each user's home subtree begins.
 */
// User creation bootstraps `/users/<userId>` style roots by convention.
const getUserRootPath = (userId: string) => normalizePath(juicefsConfig.rootPrefix, userId);

/**
 * How:
 * The helper derives a conventional project path below the owning user's root.
 *
 * What:
 * The optional project-folder path convention.
 *
 * Why:
 * Project folders are a convenience mapping, not the filesystem source of truth,
 * but a predictable location is still useful for app workflows.
 */
// Projects remain app-domain objects, but they can map to a conventional subtree.
const getProjectPath = (userId: string, projectId: string) => normalizePath(getUserRootPath(userId), 'projects', projectId);

/**
 * How:
 * The helper converts a symbolic access string into the numeric ACL ordinal
 * used by the `juicefs-node` package and underlying native ABI.
 *
 * What:
 * A convenience permission parser for sharing helpers.
 *
 * Why:
 * Higher-level sharing code often reasons in `r`, `w`, `rw`, or `rwx` terms,
 * while the filesystem package correctly expects numeric permission ordinals.
 */
// Sharing helpers accept symbolic permissions and normalize them once here.
const toAclPermission = (permission: 'r' | 'w' | 'x' | 'rw' | 'rx' | 'wx' | 'rwx' | JuiceFSAclPermission) => {
  // Preserve numeric permissions unchanged when callers already normalized them.
  if (typeof permission === 'number') {
    return permission;
  }

  // Start from zero access and accumulate bits by symbolic capability.
  let value = 0;
  // Read adds the high permission bit.
  if (permission.includes('r')) {
    value |= 4;
  }
  // Write adds the middle permission bit.
  if (permission.includes('w')) {
    value |= 2;
  }
  // Execute adds the low permission bit.
  if (permission.includes('x')) {
    value |= 1;
  }

  return value as JuiceFSAclPermission;
};

/**
 * How:
 * The helper builds the minimal unnamed access ACL entries needed to preserve
 * explicit base permissions while adding named sharing entries on top.
 *
 * What:
 * The base access-ACL constructor used by sharing helpers.
 *
 * Why:
 * Named ACL entries should not implicitly erase the owner/group/other baseline
 * rules, so the service constructs those base entries explicitly.
 */
// Sharing helpers need a stable base ACL before layering named principals on top.
const buildBaseAccessAcl = (
  ownerPermission: JuiceFSAclPermission = 7,
  groupPermission: JuiceFSAclPermission = 5,
  otherPermission: JuiceFSAclPermission = 0,
  maskPermission: JuiceFSAclPermission = 7,
): JuiceFSAclEntry[] => [
  // Owner keeps the strongest access by default.
  { scope: 'access', type: 'user', permission: ownerPermission, symbolicPermission: '' },
  // Owning group keeps the conventional shared baseline.
  { scope: 'access', type: 'group', permission: groupPermission, symbolicPermission: '' },
  // Other stays private by default unless a caller chooses otherwise.
  { scope: 'access', type: 'other', permission: otherPermission, symbolicPermission: '' },
  // Mask bounds the effective access of named user/group entries.
  { scope: 'access', type: 'mask', permission: maskPermission, symbolicPermission: '' },
];

/**
 * How:
 * The service ensures the user's root exists, applies restrictive base mode
 * bits, and optionally applies textual ownership when the caller provides it.
 *
 * What:
 * The user-root bootstrap operation.
 *
 * Why:
 * User creation was the agreed bootstrap point for filesystem ownership, so
 * the API needs one explicit method that materializes that root.
 */
// This is the service entry point for the agreed user-root bootstrap flow.
const ensureUserRoot = async (userId: string, owner?: string, group?: string) => {
  // Derive the canonical user root path from the shared convention.
  const pathname = getUserRootPath(userId);
  // Recursively create the path and treat preexistence as acceptable.
  getClient().makedirs(pathname, 0o700, true);
  // Reapply restrictive owner-only mode so the root stays private by default.
  getClient().chmod(pathname, 0o700);
  // Apply textual ownership only when the caller supplied both principal names.
  if (owner && group) {
    getClient().setOwner(pathname, owner, group);
  }
  // Return the path so higher layers can persist or reuse it immediately.
  return pathname;
};

/**
 * How:
 * The helper replaces the access ACL with a base ACL plus one named user rule.
 *
 * What:
 * A convenience user-sharing operation.
 *
 * Why:
 * The API will commonly want to grant one user direct access to a folder
 * without forcing route handlers to handcraft ACL entry arrays.
 */
// Named-user sharing is a first-class helper because it is a common app workflow.
const grantUserAccess = async (pathname: string, userName: string, permission: 'r' | 'w' | 'x' | 'rw' | 'rx' | 'wx' | 'rwx' | JuiceFSAclPermission) => {
  // Normalize the caller-facing symbolic permission to the native ordinal.
  const normalizedPermission = toAclPermission(permission);
  // Build a replace-style ACL payload that preserves base entries.
  const entries: JuiceFSAclEntry[] = [
    ...buildBaseAccessAcl(7, 5, 0, normalizedPermission),
    // Add one named user entry for the requested principal.
    { scope: 'access', type: 'user', name: userName, permission: normalizedPermission, symbolicPermission: '' },
  ];
  // Replace the access ACL on the target path with the new ruleset.
  getClient().setAcl(pathname, entries, 'access');
};

/**
 * How:
 * The helper replaces the access ACL with a base ACL plus one named group rule.
 *
 * What:
 * A convenience group-sharing operation.
 *
 * Why:
 * Group-based sharing is the other core filesystem sharing primitive we agreed
 * on for tenant and project access patterns.
 */
// Named-group sharing mirrors named-user sharing at the service boundary.
const grantGroupAccess = async (pathname: string, groupName: string, permission: 'r' | 'w' | 'x' | 'rw' | 'rx' | 'wx' | 'rwx' | JuiceFSAclPermission) => {
  // Normalize the caller-facing symbolic permission to the native ordinal.
  const normalizedPermission = toAclPermission(permission);
  // Build a replace-style ACL payload that preserves base entries.
  const entries: JuiceFSAclEntry[] = [
    ...buildBaseAccessAcl(7, 5, 0, normalizedPermission),
    // Add one named group entry for the requested principal.
    { scope: 'access', type: 'group', name: groupName, permission: normalizedPermission, symbolicPermission: '' },
  ];
  // Replace the access ACL on the target path with the new ruleset.
  getClient().setAcl(pathname, entries, 'access');
};

// Thin wrappers below keep the API service surface filesystem-oriented and stable.
const stat = async (pathname: string): Promise<JuiceFSStat> => getClient().stat(pathname);
const exists = async (pathname: string): Promise<boolean> => getClient().exists(pathname);
const listdir = async (pathname: string, options?: JuiceFSListDirOptions) => getClient().listdir(pathname, options);
const mkdir = async (pathname: string, mode?: number) => getClient().mkdir(pathname, mode);
const makedirs = async (pathname: string, mode?: number, existOk?: boolean) => getClient().makedirs(pathname, mode, existOk);
const rename = async (oldPathname: string, newPathname: string) => getClient().rename(oldPathname, newPathname);
const remove = async (pathname: string) => getClient().remove(pathname);
const rmdir = async (pathname: string) => getClient().rmdir(pathname);
const rmr = async (pathname: string) => getClient().rmr(pathname);
const chmod = async (pathname: string, mode: number) => getClient().chmod(pathname, mode);
const chown = async (pathname: string, uid: number, gid: number) => getClient().chown(pathname, uid, gid);
const setOwner = async (pathname: string, owner: string, group: string) => getClient().setOwner(pathname, owner, group);
const utime = async (pathname: string, times?: Partial<JuiceFSTimes>) => getClient().utime(pathname, times);
const getAcl = async (pathname: string, scope: JuiceFSAclScope = 'access') => getClient().getAcl(pathname, scope);
const setAcl = async (pathname: string, entries: readonly JuiceFSAclEntry[], scope: JuiceFSAclScope = 'access') =>
  getClient().setAcl(pathname, entries, scope);
const removeAcl = async (pathname: string, scope: JuiceFSAclScope = 'access') => getClient().removeAcl(pathname, scope);

/**
 * How:
 * The helper closes and clears the memoized client so tests or graceful
 * shutdown paths can release the native JuiceFS handle deterministically.
 *
 * What:
 * The filesystem-service teardown operation.
 *
 * Why:
 * The shared native client should be explicitly terminable in long-running API
 * processes and tests.
 */
// Tests and shutdown code need a deterministic way to release the native handle.
const close = async () => {
  // No-op when the service never initialized the client.
  if (!client) {
    return;
  }
  // Close the live native client before clearing the cached reference.
  client.close();
  // Forget the closed client so later callers can lazily rebuild it if needed.
  client = null;
};

export default {
  close,
  getClient,
  getUserRootPath,
  getProjectPath,
  ensureUserRoot,
  grantUserAccess,
  grantGroupAccess,
  stat,
  exists,
  listdir,
  mkdir,
  makedirs,
  rename,
  remove,
  rmdir,
  rmr,
  chmod,
  chown,
  setOwner,
  utime,
  getAcl,
  setAcl,
  removeAcl,
};
