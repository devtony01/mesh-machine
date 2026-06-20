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
export type JuiceFSIdentityContext = {
    user?: string;
    group?: string;
    superuser?: string;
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
export type JuiceFSClientOptions = {
    meta: string;
    libraryPath?: string;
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
    identity?: JuiceFSIdentityContext;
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
export type JuiceFSStat = {
    mode: number;
    size: number;
    mtime: number;
    atime: number;
    user: string;
    group: string;
    isDirectory: boolean;
    hasAcl: boolean;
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
export type JuiceFSDirEntry = {
    name: string;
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
export type JuiceFSListDirOptions = {
    detail?: boolean;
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
export type JuiceFSTimes = {
    atime: number;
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
export type JuiceFSAclEntry = {
    scope: JuiceFSAclScope;
    type: JuiceFSAclEntryType;
    name?: string;
    permission: JuiceFSAclPermission;
    symbolicPermission: string;
};
//# sourceMappingURL=types.d.ts.map