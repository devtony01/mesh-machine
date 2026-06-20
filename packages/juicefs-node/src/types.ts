// Algorithm:
// 1. Define the data the Node layer must send into the native bridge.
// 2. Define the data the native bridge must return to higher-level callers.
// 3. Keep these shapes explicit so the FFI boundary does not leak through the package.
//
// First principles:
// - The client needs configuration, identity context, and a few filesystem return shapes.
// - Filesystem consumers care about file stats, directory entries, and timestamp mutations.
//
// Reductive:
// - Do not expose native struct layouts directly in the public API.
// - Do not couple callers to `ffi-rs` concepts.
//
// Inductive:
// - We need option types for client construction.
// - We need result types for `stat` and `listdir`.
// - We need a small type for `utime`.
// - We need ACL entry types for `getAcl` and `setAcl`.

/**
 * How:
 * The public type layer models only the values the Node wrapper needs to send
 * into JuiceFS or return from JuiceFS.
 *
 * What:
 * The shared public data-shape definitions for the package.
 *
 * Why:
 * Explicit types keep the ABI boundary narrow and prevent consumers from having
 * to learn native struct layouts or `ffi-rs` conventions.
 */
// These identity fields match the textual identity context expected by `jfs_init`.
export type JuiceFSIdentityContext = {
  // The effective user name used for JuiceFS ownership and permission context.
  user?: string;
  // The effective primary group name used for permission context.
  group?: string;
  // The superuser identity the SDK uses for elevated operations when needed.
  superuser?: string;
  // The superuser group paired with the superuser identity.
  supergroup?: string;
};

/**
 * How:
 * The option bag groups library location, metadata backend configuration, cache
 * controls, and identity settings into one construction-time input object.
 *
 * What:
 * The high-level client bootstrap contract.
 *
 * Why:
 * Client creation must be deterministic, and that only works if all startup
 * inputs are explicit and type-checked in one place.
 */
// These options describe everything the high-level Node client needs to bootstrap JuiceFS.
export type JuiceFSClientOptions = {
  // The metadata engine connection string is required by JuiceFS.
  meta: string;
  // The shared library path is optional here because we also allow an env-var fallback.
  libraryPath?: string;
  // The remaining fields mirror the upstream JuiceFS SDK configuration surface.
  bucket?: string;
  storageClass?: string;
  readOnly?: boolean;
  noSession?: boolean;
  noBgJob?: boolean;
  openCache?: string;
  cacheDir?: string;
  cacheSize?: string;
  freeSpace?: string;
  cacheChecksum?: string;
  cacheEviction?: string;
  cacheScanInterval?: string;
  cacheExpire?: string;
  writeback?: boolean;
  bufferSize?: string;
  prefetch?: number;
  readahead?: string;
  uploadLimit?: string;
  downloadLimit?: string;
  maxUploads?: number;
  maxDownloads?: number;
  maxDeletes?: number;
  ioRetries?: number;
  getTimeout?: string;
  putTimeout?: string;
  attrCache?: string;
  entryCache?: string;
  dirEntryCache?: string;
  debug?: boolean;
  noUsageReport?: boolean;
  accessLog?: string;
  pushGateway?: string;
  pushInterval?: string;
  // Identity is optional because local OS identity is a sane default for bootstrap.
  identity?: JuiceFSIdentityContext;
  // Extra config overrides keep the wrapper usable when upstream SDK options evolve.
  configOverrides?: Record<string, unknown>;
};

/**
 * How:
 * The bridge parses the packed native stat buffer into named scalar fields and
 * small derived booleans before exposing it to callers.
 *
 * What:
 * The high-level file metadata result shape.
 *
 * Why:
 * Higher-level code should not decode bit masks or byte offsets just to answer
 * ordinary filesystem questions.
 */
// This is the parsed, high-level metadata shape returned from packed native stat bytes.
export type JuiceFSStat = {
  // The raw packed mode field from JuiceFS.
  mode: number;
  // The file size in bytes.
  size: number;
  // Modification time represented as a number because the bridge only transports scalars.
  mtime: number;
  // Access time represented with the same convention as `mtime`.
  atime: number;
  // Owner name parsed from the packed stat payload.
  user: string;
  // Group name parsed from the packed stat payload.
  group: string;
  // Pre-decoded directory flag so callers do not have to inspect mode bits manually.
  isDirectory: boolean;
  // Pre-decoded ACL flag so higher layers can reason about ACL-aware files quickly.
  hasAcl: boolean;
  // Traditional UNIX permission bits isolated from the packed mode word.
  permissions: number;
};

/**
 * How:
 * A directory entry pairs the relative name discovered during listing with the
 * parsed stat payload associated with that name.
 *
 * What:
 * The detailed directory listing entry shape.
 *
 * Why:
 * Rich file-manager views need both the entry label and its metadata in the
 * same object so callers do not have to join separate results.
 */
// Each detailed directory entry is just a name plus a parsed stat payload.
export type JuiceFSDirEntry = {
  // File or directory name relative to the listed folder.
  name: string;
  // Detailed metadata for that entry.
  stat: JuiceFSStat;
};

/**
 * How:
 * The listing options control whether the bridge should return cheap names-only
 * results or parse the richer packed stat data for each entry.
 *
 * What:
 * The directory listing configuration shape.
 *
 * Why:
 * Different consumers optimize for different tradeoffs, and the package needs a
 * typed way to express that choice.
 */
// Directory listing supports either names-only or full-detail behavior.
export type JuiceFSListDirOptions = {
  // `detail` toggles between a string[] result and a stat-bearing entry[] result.
  detail?: boolean;
  // `bufferSize` allows callers to tune the packed native listing buffer.
  bufferSize?: number;
};

/**
 * How:
 * The bridge only needs two scalar timestamps to call the native `utime`
 * primitive, so the type stays intentionally small.
 *
 * What:
 * The timestamp mutation payload.
 *
 * Why:
 * Keeping the shape minimal reduces ambiguity and makes it obvious which time
 * fields the current package actually controls.
 */
// `utime` needs only access and modification times.
export type JuiceFSTimes = {
  // Access time in the same scalar format expected by the native API.
  atime: number;
  // Modification time in the same scalar format expected by the native API.
  mtime: number;
};

/**
 * How:
 * The ACL scope type mirrors the two native ACL namespaces that JuiceFS
 * exposes: access ACLs on the object itself and default ACLs inherited by
 * children of a directory.
 *
 * What:
 * The public ACL scope discriminator.
 *
 * Why:
 * The native API addresses ACL rules by numeric scope ids, but callers should
 * work with explicit names instead of magic integers.
 */
// ACL scope stays textual at the public API boundary.
export type JuiceFSAclScope = 'access' | 'default';

/**
 * How:
 * The entry type union enumerates the principal kinds supported by the native
 * ACL wire format.
 *
 * What:
 * The public ACL entry-category discriminator.
 *
 * Why:
 * Callers need to say whether a rule targets the owner, owning group, other,
 * mask, or a named user/group principal.
 */
// ACL entry kinds mirror the underlying POSIX ACL categories.
export type JuiceFSAclEntryType = 'user' | 'group' | 'other' | 'mask';

/**
 * How:
 * The permission value is modeled as the native ordinal that JuiceFS persists,
 * where `0` means no access and `7` means full `rwx` access.
 *
 * What:
 * The scalar ACL permission domain.
 *
 * Why:
 * The native ACL ABI uses numeric permission ordinals, so preserving that
 * representation keeps the Node wrapper honest and easy to serialize.
 */
// ACL permissions stay numeric because that is the exact native transport form.
export type JuiceFSAclPermission = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

/**
 * How:
 * Each parsed ACL entry reports its scope, entry type, optional named
 * principal, numeric permission, and a derived symbolic string.
 *
 * What:
 * The public ACL entry shape returned by the bridge and accepted by setters.
 *
 * Why:
 * Callers need one stable data model for ACL reads and writes without learning
 * the packed `getfacl`/`setfacl` buffer details.
 */
// This is the Node-facing ACL rule shape.
export type JuiceFSAclEntry = {
  // Access ACLs apply to the current object; default ACLs are inherited by children.
  scope: JuiceFSAclScope;
  // The principal category controlled by this rule.
  type: JuiceFSAclEntryType;
  // Named principals are used only for named users and groups.
  name?: string;
  // The native numeric permission ordinal.
  permission: JuiceFSAclPermission;
  // A convenience symbolic rendering such as `rwx` or `r-x`.
  symbolicPermission: string;
};
