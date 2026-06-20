// Algorithm:
// 1. Resolve the shared library path and load `libjfs.so` exactly once per path.
// 2. Build the JSON configuration and identity payload expected by `jfs_init`.
// 3. Create a native handle and keep it with a stable per-thread token.
// 4. Expose one method per JuiceFS ABI function that the high-level client needs.
// 5. Parse packed binary outputs from stat and listdir into Node-friendly objects.
//
// First principles:
// - JuiceFS is exposed here as a shared library, so the Node side must respect its ABI.
// - The ABI speaks in terms of strings, numbers, packed buffers, and return codes.
// - The app needs predictable filesystem semantics, not FFI mechanics.
//
// Reductive:
// - Do not let multiple callers reopen the same shared library under random aliases.
// - Do not spread errno translation logic across methods.
// - Do not expose packed byte layouts outside this file.
//
// Inductive:
// - We need library loading.
// - We need config and identity normalization.
// - We need a generic native-call helper.
// - We need parsers for packed stat and listdir data.
// - We need a bridge class that owns the handle and exposes ABI methods.
//
// Deductive:
// - If the native SDK is deterministic for a given config and identity, then the Node
//   wrapper can stay deterministic by centralizing initialization, parsing, and errors.
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { threadId } from 'node:worker_threads';
import { DataType, load, open } from 'ffi-rs';
import { createNativeError } from './errors.js';
const DEFAULT_BUFFER_SIZE = 32 << 10;
// The packed stat format currently fits inside 130 bytes in the upstream SDK.
const STAT_BUFFER_SIZE = 130;
// ACL payloads are small initially but can grow with named principals.
const INITIAL_ACL_BUFFER_SIZE = 1024;
const NO_ACL_ERRNOS = new Set([61, 93]);
// Each resolved library path is mapped to a stable alias because `ffi-rs` uses aliases.
const libraryAliases = new Map();
/**
 * How:
 * The helper resolves the physical library path, then hex-encodes it into a
 * deterministic alias string safe for `ffi-rs`.
 *
 * What:
 * The alias generator for one shared-library path.
 *
 * Why:
 * `ffi-rs` loads libraries by alias, so different path spellings for the same
 * file must collapse to one stable in-process identity.
 */
// This helper guarantees that the same physical shared library always gets the same alias.
const buildLibraryAlias = (libraryPath) => {
    // Resolve first so different relative paths to the same file collapse to one canonical key.
    const normalized = path.resolve(libraryPath);
    // Hex encoding keeps the alias deterministic while avoiding unsafe path characters.
    return `juicefs_${Buffer.from(normalized).toString('hex')}`;
};
/**
 * How:
 * The function canonicalizes the path, checks a process-local alias cache, and
 * only calls `open` the first time a library path is encountered.
 *
 * What:
 * The shared-library loader and alias cache.
 *
 * Why:
 * Loading the same library repeatedly under new aliases is unnecessary and
 * makes native state management harder to reason about.
 */
// This function is the one-time library bootstrap for any given `libjfs.so` path.
const ensureLibrary = (libraryPath) => {
    // Use a canonical absolute path as the cache key.
    const normalizedPath = path.resolve(libraryPath);
    // If we already opened this library, return the cached alias immediately.
    const existingAlias = libraryAliases.get(normalizedPath);
    if (existingAlias) {
        return existingAlias;
    }
    // Compute a deterministic alias for first-time load.
    const alias = buildLibraryAlias(normalizedPath);
    // Register the shared library with `ffi-rs`.
    open({
        library: alias,
        path: normalizedPath,
    });
    // Cache the alias so future callers reuse the same loaded library identity.
    libraryAliases.set(normalizedPath, alias);
    return alias;
};
/**
 * How:
 * The helper starts from the optional caller-provided identity override, fills
 * in missing values from the local runtime environment, and returns a complete
 * textual identity object.
 *
 * What:
 * The textual identity normalizer for `jfs_init`.
 *
 * Why:
 * The native SDK expects explicit user and group strings, so the bridge needs a
 * single place that turns partial Node input into a complete identity context.
 */
// `jfs_init` expects textual identity values, so we normalize them here once.
const resolveIdentity = (identity = {}) => {
    // Default to the current OS username unless the caller explicitly overrides it.
    const currentUser = identity.user ?? os.userInfo().username;
    // Node cannot provide group names directly, so we shell out only for this small lookup.
    const currentGroup = identity.group ?? safeExec('id', ['-gn']) ?? currentUser;
    // Keep a default superuser identity aligned with typical POSIX expectations.
    const superuser = identity.superuser ?? 'root';
    // Resolve the superuser group, falling back to `root` if the lookup is unavailable.
    const supergroup = identity.supergroup ?? safeExec('id', ['-gn', 'root']) ?? 'root';
    return {
        user: currentUser,
        group: currentGroup,
        superuser,
        supergroup,
    };
};
/**
 * How:
 * The helper prefers the explicit constructor option, falls back to the
 * environment variable, validates presence, and returns an absolute path.
 *
 * What:
 * The native shared-library path resolver.
 *
 * Why:
 * Startup behavior must be deterministic, and path resolution should not be
 * duplicated across constructors or tests.
 */
// Library path resolution is centralized so startup behavior stays predictable.
const resolveLibraryPath = (options) => {
    // Prefer the explicit constructor option over the environment variable.
    const libraryPath = options.libraryPath ?? process.env.JFS_LIBRARY_PATH;
    if (!libraryPath) {
        throw new Error('JuiceFS library path is required. Set options.libraryPath or JFS_LIBRARY_PATH.');
    }
    // Convert to an absolute path before handing it to the loader.
    return path.resolve(libraryPath);
};
/**
 * How:
 * The function copies the relevant Node options into the upstream JuiceFS JSON
 * config keys, applies stable defaults, then merges explicit overrides last.
 *
 * What:
 * The Node-to-JuiceFS JSON configuration serializer.
 *
 * Why:
 * `jfs_init` accepts configuration as JSON text, so Node options have to be
 * normalized into exactly that transport shape.
 */
// This function translates Node options into the JSON config shape expected by JuiceFS.
const buildJsonConfig = (options) => JSON.stringify({
    // The metadata backend is the only required JuiceFS runtime dependency.
    meta: options.meta,
    // The remaining fields mirror upstream config keys to preserve parity with Python.
    bucket: options.bucket ?? '',
    storageClass: options.storageClass ?? '',
    readOnly: options.readOnly ?? false,
    noSession: options.noSession ?? false,
    noBGJob: options.noBgJob ?? true,
    openCache: options.openCache ?? '0',
    cacheDir: options.cacheDir ?? 'memory',
    cacheSize: options.cacheSize ?? '100M',
    freeSpace: options.freeSpace ?? '0.1',
    writeback: options.writeback ?? false,
    cacheChecksum: options.cacheChecksum ?? 'none',
    cacheEviction: options.cacheEviction ?? '2-random',
    cacheScanInterval: options.cacheScanInterval ?? '1m',
    cacheExpire: options.cacheExpire ?? '0',
    memorySize: options.bufferSize ?? '300M',
    prefetch: options.prefetch ?? 1,
    readahead: options.readahead ?? '0',
    uploadLimit: options.uploadLimit ?? '0',
    downloadLimit: options.downloadLimit ?? '0',
    maxUploads: options.maxUploads ?? 1,
    maxDownloads: options.maxDownloads ?? 200,
    maxDeletes: options.maxDeletes ?? 0,
    ioRetries: options.ioRetries ?? 10,
    getTimeout: options.getTimeout ?? '60s',
    putTimeout: options.putTimeout ?? '60s',
    attrTimeout: options.attrCache ?? '1s',
    entryTimeout: options.entryCache ?? '0s',
    dirEntryTimeout: options.dirEntryCache ?? '1s',
    debug: options.debug ?? false,
    noUsageReport: options.noUsageReport ?? false,
    accessLog: options.accessLog ?? '',
    pushGateway: options.pushGateway ?? '',
    pushInterval: options.pushInterval ?? '10',
    // `autoCreate` and `caller` keep the Node bootstrap aligned with the upstream SDK path.
    autoCreate: true,
    caller: 1,
    // Caller overrides are merged last so advanced use cases can opt in to new SDK knobs.
    ...(options.configOverrides ?? {}),
}, 
// Compact JSON is enough because the native side only needs machine-readable config.
null, 0);
/**
 * How:
 * The token combines the process id and worker-thread id into one numeric value.
 *
 * What:
 * The per-thread native caller identifier.
 *
 * Why:
 * The native SDK tracks state by caller token, so each Node thread needs a
 * stable identity that does not collide with another thread in the same process.
 */
// The native SDK expects a stable numeric caller token for per-thread internal state.
export const getNativeThreadToken = () => process.pid * 1_000_000 + threadId;
/**
 * How:
 * The helper sends the call descriptor to `ffi-rs`, inspects numeric return
 * values, and throws a normalized error when the upstream SDK reports errno.
 *
 * What:
 * The generic ABI invocation wrapper.
 *
 * Why:
 * One centralized call path keeps error handling and FFI semantics consistent
 * across every bridge method.
 */
// This helper is the choke point for every FFI call into JuiceFS.
const callNative = (options) => {
    // Execute the ABI call using the types and values provided by the caller.
    const result = load(options);
    // Negative numeric return values represent errno failures in the upstream SDK.
    if (typeof result === 'number' && result < 0) {
        throw createNativeError(options.funcName, result);
    }
    // On success, return the typed value unchanged.
    return result;
};
/**
 * How:
 * The parser walks forward from a byte offset until it finds the null
 * terminator, then decodes only the bytes before that terminator.
 *
 * What:
 * A tiny packed-buffer C-string reader.
 *
 * Why:
 * The JuiceFS stat payload encodes owner and group names as zero-terminated
 * strings, so one reusable helper keeps the parsing logic simple and correct.
 */
// Packed stat payloads embed zero-terminated strings, so we need a tiny C-string reader.
const readCString = (buffer, offset) => {
    // Start at the byte offset supplied by the caller.
    let cursor = offset;
    // Walk forward until we hit the zero terminator or the end of the buffer.
    while (cursor < buffer.length && buffer[cursor] !== 0) {
        cursor += 1;
    }
    return {
        // Decode only the bytes before the terminator.
        value: buffer.toString('utf8', offset, cursor),
        // Skip the terminator so the caller can continue parsing the next field.
        nextOffset: cursor + 1,
    };
};
/**
 * How:
 * The helper maps the public textual ACL scope into the exact numeric ids used
 * by the native ABI, where access ACLs are `1` and default ACLs are `2`.
 *
 * What:
 * The scope-to-ABI discriminator mapper.
 *
 * Why:
 * The public API should use descriptive scope names, while the FFI layer must
 * still send the numeric values the Go code expects.
 */
// ACL scopes stay textual publicly and become numeric only at the FFI edge.
const scopeToAclType = (scope) => (scope === 'access' ? 1 : 2);
/**
 * How:
 * The helper renders the three low permission bits into the familiar `rwx`
 * symbolic form using bit tests.
 *
 * What:
 * A convenience formatter for numeric ACL permissions.
 *
 * Why:
 * Numeric permissions are correct for the wire format, but symbolic rendering
 * makes diagnostics and UI-facing logging much easier to read.
 */
// A symbolic string is useful for humans even though the ABI stores ordinals.
const formatAclPermission = (permission) => `${permission & 4 ? 'r' : '-'}${permission & 2 ? 'w' : '-'}${permission & 1 ? 'x' : '-'}`;
/**
 * How:
 * The helper validates that a numeric value falls inside the ACL permission
 * range supported by the native ABI and then narrows the type.
 *
 * What:
 * The ACL permission validator and type-narrower.
 *
 * Why:
 * ACL parsing and serialization should fail early on impossible values rather
 * than silently propagating malformed permission ordinals.
 */
// This keeps bad ACL permission values from leaking deeper into the bridge.
const normalizeAclPermission = (permission) => {
    if (!Number.isInteger(permission) || permission < 0 || permission > 7) {
        throw new Error(`Invalid ACL permission value: ${permission}`);
    }
    return permission;
};
/**
 * How:
 * The helper appends one parsed ACL entry to the target array, deriving the
 * symbolic permission string from the numeric permission as it goes.
 *
 * What:
 * A tiny constructor helper for parsed ACL entries.
 *
 * Why:
 * ACL parsing creates several entry variants, so one constructor helper keeps
 * that assembly logic consistent and compact.
 */
// Parsing ACLs repeats the same object assembly pattern several times.
const pushAclEntry = (entries, scope, type, permission, name) => {
    // Validate and narrow the incoming numeric permission before storing it.
    const normalizedPermission = normalizeAclPermission(permission);
    // Store the canonical ACL entry shape expected by the public API.
    entries.push({
        scope,
        type,
        name,
        permission: normalizedPermission,
        symbolicPermission: formatAclPermission(normalizedPermission),
    });
};
/**
 * How:
 * The parser treats the incoming bytes as a fixed binary layout: it reads the
 * numeric header fields by offset using the host-native endianness used by the
 * upstream `NewNativeBuffer`, then decodes the trailing textual fields.
 *
 * What:
 * The packed-stat decoder.
 *
 * Why:
 * Callers need named metadata fields and derived semantic flags, not a raw byte
 * array with implicit offsets. Matching the native byte order is essential,
 * because the Java and Go SDKs both read and write this packed layout using
 * native-endian buffer helpers rather than a forced network byte order.
 */
// This parser converts the compact native stat layout into a named JavaScript object.
export const parsePackedStat = (bytes, size) => {
    // Wrap the provided bytes in a Node Buffer so binary reads become simple.
    const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, size);
    // Mode is the first 4 bytes in the packed layout and is written in native endianness.
    const mode = buffer.readUInt32LE(0);
    // The user string begins after mode + size + mtime + atime.
    const user = readCString(buffer, 28);
    // The group string follows immediately after the user string.
    const group = readCString(buffer, user.nextOffset);
    return {
        mode,
        // Size, mtime, and atime follow the same native-endian encoding as the mode word.
        size: Number(buffer.readBigUInt64LE(4)),
        mtime: Number(buffer.readBigUInt64LE(12)),
        atime: Number(buffer.readBigUInt64LE(20)),
        user: user.value,
        group: group.value,
        // The Go SDK packs extra semantic flags into the mode word.
        isDirectory: ((mode >>> 31) & 1) === 1,
        hasAcl: ((mode >>> 18) & 1) === 1,
        // The low 9 bits are the traditional permission bits.
        permissions: mode & 0o777,
    };
};
/**
 * How:
 * The parser reads the fixed ACL header in native endianness, then walks the
 * trailing named-principal section using zero-terminated names followed by
 * 16-bit permissions, exactly as `jfs_getfacl` emits them.
 *
 * What:
 * The packed ACL decoder for one native `getfacl` response.
 *
 * Why:
 * The native ACL wire format is not self-describing to JavaScript callers, so
 * the bridge has to reconstruct explicit scoped ACL entry objects.
 */
// `getfacl` returns a dedicated packed ACL layout that we decode here once.
export const parseAclEntries = (bytes, size, scope) => {
    // Use the reported or allocated ACL buffer as a Node Buffer for typed reads.
    const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, size);
    // The first four 16-bit fields carry the unnamed owner/group/other/mask permissions.
    const ownerPermission = buffer.readInt16LE(0);
    const groupPermission = buffer.readInt16LE(2);
    const otherPermission = buffer.readInt16LE(4);
    const maskPermission = buffer.readInt16LE(6);
    // The next two 16-bit fields tell us how many named users and groups follow.
    const namedUsers = buffer.readUInt16LE(8);
    const namedGroups = buffer.readUInt16LE(10);
    // Collect all parsed ACL entries here in public API shape.
    const entries = [];
    // Unnamed owner permissions become the base USER ACL entry when present.
    if (ownerPermission !== -1) {
        pushAclEntry(entries, scope, 'user', ownerPermission);
    }
    // Unnamed owning-group permissions become the base GROUP ACL entry when present.
    if (groupPermission !== -1) {
        pushAclEntry(entries, scope, 'group', groupPermission);
    }
    // Unnamed world permissions become the OTHER ACL entry when present.
    if (otherPermission !== -1) {
        pushAclEntry(entries, scope, 'other', otherPermission);
    }
    // The mask entry is optional and limits effective named-user/group access.
    if (maskPermission !== -1) {
        pushAclEntry(entries, scope, 'mask', maskPermission);
    }
    // Named principal records start immediately after the fixed 12-byte ACL header.
    let offset = 12;
    for (let index = 0; index < namedUsers + namedGroups; index += 1) {
        // Each record starts with a zero-terminated principal name.
        const name = readCString(buffer, offset);
        // Advance past the name and its terminator before reading the permission field.
        offset = name.nextOffset;
        // Named-entry permissions are emitted as 16-bit values by `jfs_getfacl`.
        const permission = buffer.readUInt16LE(offset);
        // Advance so the next loop iteration starts at the next principal record.
        offset += 2;
        // The first `namedUsers` records are users; the rest are groups.
        pushAclEntry(entries, scope, index < namedUsers ? 'user' : 'group', permission, name.value);
    }
    // Return the fully reconstructed ACL entry list.
    return entries;
};
/**
 * How:
 * The helper detects the specific native `DEFAULT` ACL shape that JuiceFS
 * returns after `removeAcl(path, 'default')`: base user/group/other entries,
 * no mask, and no named principals.
 *
 * What:
 * The default-ACL emptiness normalizer.
 *
 * Why:
 * The raw native payload still contains copied base permissions after default
 * ACL removal, but the Java CLI semantics treat that state as "no default ACL"
 * and show no `default:` entries.
 */
// This semantic adapter keeps the Node bridge aligned with the Java `setfacl -k` expectation.
const normalizeDefaultAclEntries = (entries) => {
    // Only default ACLs need this higher-level normalization rule.
    if (entries.length === 0) {
        return entries;
    }
    // Named principals and a mask indicate a real default ACL, so preserve those cases unchanged.
    const hasNamedEntries = entries.some((entry) => typeof entry.name === 'string' && entry.name.length > 0);
    const hasMask = entries.some((entry) => entry.type === 'mask');
    if (hasNamedEntries || hasMask) {
        return entries;
    }
    // If the remaining entries are only the copied base default user/group/other trio,
    // collapse them to the empty-list semantics used by the Java ACL CLI after `-k`.
    const onlyBaseDefaults = entries.every((entry) => entry.type === 'user' || entry.type === 'group' || entry.type === 'other');
    return onlyBaseDefaults ? [] : entries;
};
/**
 * How:
 * The serializer splits unnamed base ACL entries from named user/group entries,
 * writes the fixed 12-byte header in native endianness, and then writes named
 * entries in the exact length-prefixed format expected by `jfs_setfacl`.
 *
 * What:
 * The packed ACL encoder for one native `setfacl` request.
 *
 * Why:
 * The write-side ACL wire format is different from the read-side format, so
 * the bridge needs an explicit encoder instead of trying to mirror the parser.
 */
// `setfacl` expects a different packed layout from `getfacl`, so we encode it explicitly.
const encodeAclEntries = (entries) => {
    // Start each unnamed ACL slot in the "not provided" state expected by the native ABI.
    let ownerPermission = -1;
    let groupPermission = -1;
    let otherPermission = -1;
    let maskPermission = -1;
    // Named user entries must be serialized before named group entries.
    const namedUsers = [];
    const namedGroups = [];
    for (const entry of entries) {
        // Validate each permission before placing it into the outgoing payload.
        const permission = normalizeAclPermission(entry.permission);
        // Named ACL entries require a non-empty principal string.
        const hasName = typeof entry.name === 'string' && entry.name.length > 0;
        if (hasName) {
            // Only user and group ACL entries may target a named principal.
            if (entry.type !== 'user' && entry.type !== 'group') {
                throw new Error(`Named ACL entries must be user or group entries, received "${entry.type}"`);
            }
            // Serialize the principal name once so we know its encoded byte length.
            const nameBytes = Buffer.from(entry.name, 'utf8');
            // The native wire format stores the name length in one byte, so names must fit in 255 bytes.
            if (nameBytes.length > 255) {
                throw new Error(`ACL principal name is too long: ${entry.name}`);
            }
            // Preserve the ABI ordering: named users first, then named groups.
            if (entry.type === 'user') {
                namedUsers.push({ name: entry.name, permission, nameBytes });
            }
            else {
                namedGroups.push({ name: entry.name, permission, nameBytes });
            }
            // Named entries do not participate in the unnamed base permission switch below.
            continue;
        }
        // Unnamed entries populate the fixed ACL header positions.
        switch (entry.type) {
            case 'user':
                ownerPermission = permission;
                break;
            case 'group':
                groupPermission = permission;
                break;
            case 'other':
                otherPermission = permission;
                break;
            case 'mask':
                maskPermission = permission;
                break;
        }
    }
    // Compute the total payload size: fixed header plus each named entry's length, bytes, and permission.
    const payloadSize = 12 +
        [...namedUsers, ...namedGroups].reduce((size, entry) => size + 1 + entry.nameBytes.length + 1, 0);
    // Allocate one contiguous payload buffer for the native `jfs_setfacl` call.
    const buffer = Buffer.alloc(payloadSize);
    // Write the unnamed base ACL permissions into the fixed header.
    buffer.writeInt16LE(ownerPermission, 0);
    buffer.writeInt16LE(groupPermission, 2);
    buffer.writeInt16LE(otherPermission, 4);
    buffer.writeInt16LE(maskPermission, 6);
    // Record how many named users and groups the trailing section contains.
    buffer.writeUInt16LE(namedUsers.length, 8);
    buffer.writeUInt16LE(namedGroups.length, 10);
    // Start writing named entries immediately after the 12-byte header.
    let offset = 12;
    for (const entry of namedUsers) {
        // Each record begins with the UTF-8 byte length of the principal name.
        buffer.writeUInt8(entry.nameBytes.length, offset);
        offset += 1;
        // Write the principal bytes directly after the length byte.
        entry.nameBytes.copy(buffer, offset);
        offset += entry.nameBytes.length;
        // The write-side ABI uses a one-byte permission ordinal per named entry.
        buffer.writeUInt8(entry.permission, offset);
        offset += 1;
    }
    for (const entry of namedGroups) {
        // Group entries use the exact same layout, just after the named-user block.
        buffer.writeUInt8(entry.nameBytes.length, offset);
        offset += 1;
        entry.nameBytes.copy(buffer, offset);
        offset += entry.nameBytes.length;
        buffer.writeUInt8(entry.permission, offset);
        offset += 1;
    }
    return buffer;
};
/**
 * How:
 * The helper derives the owner, group, and other permission ordinals from the
 * parsed POSIX mode bits returned by `stat`.
 *
 * What:
 * The mode-to-base-ACL converter.
 *
 * Why:
 * The Java SDK uses the access ACL baseline when auto-completing missing
 * default ACL entries, and the packed stat permission bits give the bridge the
 * same baseline information.
 */
// POSIX mode bits are the fallback source for base ACL entries when callers omit them.
const buildBaseEntriesFromPermissions = (scope, permissions) => [
    // Owner permissions occupy the high three bits of the traditional mode.
    { scope, type: 'user', permission: normalizeAclPermission((permissions >> 6) & 0o7), symbolicPermission: '' },
    // Group permissions occupy the middle three bits.
    { scope, type: 'group', permission: normalizeAclPermission((permissions >> 3) & 0o7), symbolicPermission: '' },
    // Other permissions occupy the low three bits.
    { scope, type: 'other', permission: normalizeAclPermission(permissions & 0o7), symbolicPermission: '' },
];
/**
 * How:
 * The parser reads a name-length byte, then the name bytes, then the size of
 * the packed stat payload, and finally the stat payload itself.
 *
 * What:
 * The decoder for one packed directory-listing entry.
 *
 * Why:
 * `jfs_listdir` streams concatenated entries in a byte buffer, so the bridge
 * needs a deterministic cursor-based parser.
 */
// Directory listing is also packed, so each entry must be decoded from a sequential buffer.
const parseListDirEntry = (buffer, offset) => {
    // One byte stores the UTF-8 file-name length.
    const nameLength = buffer.readUInt8(offset);
    // The file name itself comes immediately after the length byte.
    const name = buffer.toString('utf8', offset + 1, offset + 1 + nameLength);
    // The stat-size byte follows the name bytes.
    const statSizeOffset = offset + 1 + nameLength;
    const statSize = buffer.readUInt8(statSizeOffset);
    // The packed stat payload begins after the stat-size byte.
    const statOffset = statSizeOffset + 1;
    const statBytes = buffer.subarray(statOffset, statOffset + statSize);
    return {
        entry: {
            name,
            // Reuse the same stat parser used by direct `stat` and `lstat`.
            stat: parsePackedStat(statBytes, statSize),
        },
        // Advance the cursor to the start of the next packed entry.
        nextOffset: statOffset + statSize,
    };
};
/**
 * How:
 * The helper executes a small external command synchronously and converts any
 * failure into `undefined` instead of an exception.
 *
 * What:
 * A best-effort command runner used only for identity discovery.
 *
 * Why:
 * Node exposes the username easily but not the primary group name, so startup
 * needs a narrow escape hatch for local identity resolution.
 */
// This helper fills the gap where Node cannot directly provide textual group names.
const safeExec = (command, args) => {
    try {
        // Synchronous execution is acceptable here because it happens only at client startup.
        return execFileSync(command, args, { encoding: 'utf8' }).trim();
    }
    catch {
        // Failing closed is safer than making initialization explode on a best-effort identity lookup.
        return undefined;
    }
};
/**
 * How:
 * The bridge performs one-time library loading and native initialization, then
 * exposes one method per JuiceFS ABI function required by the high-level client.
 *
 * What:
 * The low-level native bridge for the JuiceFS shared library.
 *
 * Why:
 * Keeping ABI details in one class makes the rest of the package reason in
 * filesystem terms instead of threading, buffer, and FFI mechanics.
 */
// This class is the only place that should know the actual JuiceFS ABI details.
export class JuiceFSNativeBridge {
    name;
    options;
    // This is the stable alias returned by the library loader.
    library;
    // This token scopes native state to the current Node thread.
    threadToken;
    // This numeric handle is the native filesystem session returned by `jfs_init`.
    handle;
    constructor(
    // Keep the logical volume name because the native init call requires it.
    name, 
    // Store options so bridge construction remains deterministic and inspectable.
    options) {
        this.name = name;
        this.options = options;
        // Resolve and lazily load the shared library once for this path.
        this.library = ensureLibrary(resolveLibraryPath(options));
        // Compute the thread-sensitive token before any native call occurs.
        this.threadToken = getNativeThreadToken();
        // Normalize textual identity fields into the exact strings expected by `jfs_init`.
        const identity = resolveIdentity(options.identity);
        // Serialize Node options into the JSON blob the Go SDK expects.
        const jsonConfig = buildJsonConfig(options);
        // Initialize a native filesystem handle.
        this.handle = callNative({
            library: this.library,
            funcName: 'jfs_init',
            retType: DataType.I64,
            paramsType: [
                DataType.I64,
                DataType.I32,
                DataType.String,
                DataType.String,
                DataType.String,
                DataType.String,
                DataType.String,
                DataType.String,
            ],
            paramsValue: [
                0,
                0,
                name,
                jsonConfig,
                identity.user,
                identity.group,
                identity.superuser,
                identity.supergroup,
            ],
        });
        // A zero handle is invalid even if the call did not return a negative errno.
        if (this.handle === 0) {
            throw new Error(`jfs_init returned an invalid handle for volume "${name}"`);
        }
    }
    /**
     * How:
     * The method reuses the exact thread token and native handle captured during
     * initialization and passes them to the native termination symbol. No new
     * state is computed here because teardown must target the same session that
     * `jfs_init` created.
     *
     * What:
     * The bridge teardown operation for the native JuiceFS session.
     *
     * Why:
     * Native lifecycle symmetry keeps ownership explicit: the code that opened the
     * session is also responsible for terminating it using the same identity and
     * handle values.
     */
    // Teardown mirrors the initialization path and uses the same thread token.
    close() {
        callNative({
            library: this.library,
            funcName: 'jfs_term',
            retType: DataType.I32,
            paramsType: [DataType.I64, DataType.I64],
            paramsValue: [this.threadToken, this.handle],
        });
    }
    /**
     * How:
     * The method allocates a fixed-size byte buffer sized for the packed stat
     * layout, passes that buffer to the native `jfs_stat1` call, receives the
     * exact number of bytes written by the native SDK, and then parses only that
     * populated slice into a high-level `JuiceFSStat` object.
     *
     * What:
     * The symlink-following metadata lookup primitive at the ABI layer.
     *
     * Why:
     * The upstream ABI does not return a JavaScript object. It returns packed
     * bytes, so the bridge has to own both temporary buffer management and the
     * decoding algorithm that turns those bytes into structured metadata.
     */
    // `stat` allocates the packed buffer once per call and decodes it after the native write.
    stat(pathname) {
        // The Go SDK writes the packed stat payload into a caller-provided byte buffer.
        const buffer = new Uint8Array(STAT_BUFFER_SIZE);
        // The return value is the number of bytes written into the packed stat buffer.
        const size = callNative({
            library: this.library,
            funcName: 'jfs_stat1',
            retType: DataType.I32,
            paramsType: [DataType.I64, DataType.I64, DataType.String, DataType.U8Array],
            paramsValue: [this.threadToken, this.handle, pathname, buffer],
        });
        // Decode the packed bytes into a Node-friendly stat object.
        return parsePackedStat(buffer, size);
    }
    /**
     * How:
     * The method follows the same buffer-allocation and parse flow as `stat`, but
     * it deliberately calls `jfs_lstat1` instead of `jfs_stat1`. That single
     * native-symbol choice changes the semantic meaning of the metadata: it now
     * describes the symlink object rather than the symlink target.
     *
     * What:
     * The symlink-preserving metadata lookup primitive at the ABI layer.
     *
     * Why:
     * The bridge needs to expose both metadata interpretations while still
     * returning the same parsed high-level shape to callers.
     */
    // `lstat` is identical to `stat` except for symlink-following semantics.
    lstat(pathname) {
        const buffer = new Uint8Array(STAT_BUFFER_SIZE);
        const size = callNative({
            library: this.library,
            funcName: 'jfs_lstat1',
            retType: DataType.I32,
            paramsType: [DataType.I64, DataType.I64, DataType.String, DataType.U8Array],
            paramsValue: [this.threadToken, this.handle, pathname, buffer],
        });
        return parsePackedStat(buffer, size);
    }
    /**
     * How:
     * The method forwards the pathname, masked permission bits, and umask to the
     * native `jfs_mkdir` symbol without performing recursive parent creation or
     * extra probing in JavaScript.
     *
     * What:
     * Single-directory creation at the ABI layer.
     *
     * Why:
     * The bridge should preserve the native POSIX-style distinction between
     * strict directory creation and recursive parent creation rather than hiding
     * that distinction behind one overloaded method.
     */
    // `mkdir` maps directly to the non-recursive POSIX-style directory creation primitive.
    mkdir(pathname, mode = 0o777, umask = 0) {
        callNative({
            library: this.library,
            funcName: 'jfs_mkdir',
            retType: DataType.I32,
            paramsType: [DataType.I64, DataType.I64, DataType.String, DataType.I32, DataType.I32],
            paramsValue: [this.threadToken, this.handle, pathname, mode & 0o777, umask],
        });
    }
    /**
     * How:
     * The method forwards the pathname, masked mode, umask, and `existOk` flag to
     * the recursive native directory creation symbol. The JavaScript layer does
     * not manually split the path or probe parent components because the native
     * implementation already owns that algorithm.
     *
     * What:
     * Recursive "mkdir -p" behavior at the ABI layer.
     *
     * Why:
     * Recursive directory creation has different behavior and different failure
     * semantics from strict `mkdir`, so it needs its own explicit bridge method.
     */
    // `makedirs` exposes recursive "mkdir -p" behavior.
    makedirs(pathname, mode = 0o777, existOk = false, umask = 0) {
        callNative({
            library: this.library,
            funcName: 'jfs_mkdirAll',
            retType: DataType.I32,
            paramsType: [DataType.I64, DataType.I64, DataType.String, DataType.I32, DataType.I32, DataType.Boolean],
            paramsValue: [this.threadToken, this.handle, pathname, mode & 0o777, umask, existOk],
        });
    }
    /**
     * How:
     * The method passes the path unchanged to the native file deletion symbol and
     * relies on the shared `callNative` helper to turn any errno failure into a
     * typed JavaScript error.
     *
     * What:
     * File removal at the ABI layer.
     *
     * Why:
     * Distinct destructive primitives are easier to reason about than one generic
     * deletion method with hidden branching semantics.
     */
    // Standard file removal remains separate from empty-directory and recursive removal.
    remove(pathname) {
        callNative({
            library: this.library,
            funcName: 'jfs_delete',
            retType: DataType.I32,
            paramsType: [DataType.I64, DataType.I64, DataType.String],
            paramsValue: [this.threadToken, this.handle, pathname],
        });
    }
    /**
     * How:
     * The method forwards the path to the native `rmdir` symbol and leaves the
     * empty-directory validation to the filesystem implementation itself.
     *
     * What:
     * Empty-directory removal at the ABI layer.
     *
     * Why:
     * The bridge should preserve the standard filesystem distinction between
     * removing one empty directory and removing an entire tree.
     */
    // Empty-directory removal keeps POSIX semantics distinct from recursive deletion.
    rmdir(pathname) {
        callNative({
            library: this.library,
            funcName: 'jfs_rmdir',
            retType: DataType.I32,
            paramsType: [DataType.I64, DataType.I64, DataType.String],
            paramsValue: [this.threadToken, this.handle, pathname],
        });
    }
    /**
     * How:
     * The method forwards the path to the native recursive deletion symbol and
     * lets the native side own the traversal and destruction of descendants.
     *
     * What:
     * Recursive path deletion at the ABI layer.
     *
     * Why:
     * Recursive deletion is the broadest destructive primitive on the bridge, so
     * it should remain explicit and visually distinct from narrower delete calls.
     */
    // Recursive directory removal is explicit because it is the most destructive delete path.
    removeRecursive(pathname) {
        callNative({
            library: this.library,
            funcName: 'jfs_rmr',
            retType: DataType.I32,
            paramsType: [DataType.I64, DataType.I64, DataType.String],
            paramsValue: [this.threadToken, this.handle, pathname],
        });
    }
    /**
     * How:
     * The method forwards both paths plus an explicit zero-flags value to the
     * generalized native rename symbol. That keeps the JavaScript wrapper aligned
     * with the native default behavior rather than inventing extra policy.
     *
     * What:
     * Filesystem move-or-rename at the ABI layer.
     *
     * Why:
     * The upstream SDK already models rename as one generalized primitive, so the
     * bridge should expose the common zero-flags case directly.
     */
    // Rename uses the generalized native symbol with zero flags for the default case.
    rename(oldPathname, newPathname) {
        callNative({
            library: this.library,
            funcName: 'jfs_rename0',
            retType: DataType.I32,
            paramsType: [DataType.I64, DataType.I64, DataType.String, DataType.String, DataType.U32],
            paramsValue: [this.threadToken, this.handle, oldPathname, newPathname, 0],
        });
    }
    /**
     * How:
     * The method forwards the pathname and target byte length directly to the
     * native truncation symbol. No pre-validation is added here because the
     * filesystem itself is the source of truth for whether the operation is valid.
     *
     * What:
     * In-place file size mutation at the ABI layer.
     *
     * Why:
     * Truncation is a native filesystem capability, and the bridge should expose
     * it directly instead of forcing higher layers to simulate it indirectly.
     */
    // Truncation changes file length in place.
    truncate(pathname, size) {
        callNative({
            library: this.library,
            funcName: 'jfs_truncate',
            retType: DataType.I32,
            paramsType: [DataType.I64, DataType.I64, DataType.String, DataType.U64],
            paramsValue: [this.threadToken, this.handle, pathname, size],
        });
    }
    /**
     * How:
     * The method passes the pathname and numeric mode directly to the native
     * permission-bit mutation symbol with no JavaScript-level translation beyond
     * preserving the numeric representation.
     *
     * What:
     * Coarse-grained permission-bit mutation at the ABI layer.
     *
     * Why:
     * Permission-bit mutation is still the baseline ownership and privacy control,
     * so the bridge exposes it directly rather than forcing everything through a
     * richer ACL-oriented abstraction.
     */
    // `chmod` owns the coarse permission-bit layer.
    chmod(pathname, mode) {
        callNative({
            library: this.library,
            funcName: 'jfs_chmod',
            retType: DataType.I32,
            paramsType: [DataType.I64, DataType.I64, DataType.String, DataType.I32],
            paramsValue: [this.threadToken, this.handle, pathname, mode],
        });
    }
    /**
     * How:
     * The method forwards the pathname plus numeric uid and gid unchanged to the
     * native `jfs_chown` symbol. This keeps the application's principal mapping
     * model intact all the way to the filesystem boundary.
     *
     * What:
     * Numeric ownership mutation at the ABI layer.
     *
     * Why:
     * The chosen architecture depends on app-managed numeric principal mapping, so
     * the bridge must expose a direct uid/gid ownership primitive.
     */
    // `chown` is the right primitive when higher layers already manage numeric uid/gid values.
    chown(pathname, uid, gid) {
        callNative({
            library: this.library,
            funcName: 'jfs_chown',
            retType: DataType.I32,
            paramsType: [DataType.I64, DataType.I64, DataType.String, DataType.U32, DataType.U32],
            paramsValue: [this.threadToken, this.handle, pathname, uid, gid],
        });
    }
    /**
     * How:
     * The method forwards the pathname plus textual owner and group names directly
     * to the native name-based ownership symbol without attempting to resolve or
     * normalize them in JavaScript.
     *
     * What:
     * Name-based ownership mutation at the ABI layer.
     *
     * Why:
     * The upstream SDK supports textual ownership mutation, and some deployment
     * environments still reason about principals by name instead of numeric id.
     */
    // `setOwner` is the name-based sibling to numeric `chown`.
    setOwner(pathname, owner, group) {
        callNative({
            library: this.library,
            funcName: 'jfs_setOwner',
            retType: DataType.I32,
            paramsType: [DataType.I64, DataType.I64, DataType.String, DataType.String, DataType.String],
            paramsValue: [this.threadToken, this.handle, pathname, owner, group],
        });
    }
    /**
     * How:
     * The method accepts a fully normalized timestamp payload from the high-level
     * client and forwards the two scalar values directly to the native
     * `jfs_utime` primitive in the order the ABI expects.
     *
     * What:
     * Updates access and modification times at the ABI layer.
     *
     * Why:
     * Touch-like operations and metadata-preservation workflows need explicit
     * control over file times, and the bridge is where those normalized values
     * cross into the native ABI.
     */
    // `utime` forwards the already-normalized scalar timestamps to the native API.
    utime(pathname, times) {
        callNative({
            library: this.library,
            funcName: 'jfs_utime',
            retType: DataType.I32,
            paramsType: [DataType.I64, DataType.I64, DataType.String, DataType.I64, DataType.I64],
            paramsValue: [this.threadToken, this.handle, pathname, times.mtime, times.atime],
        });
    }
    /**
     * How:
     * The method allocates a retryable ACL buffer, calls the native `jfs_getfacl`
     * symbol until the buffer is large enough, and then decodes the returned
     * payload into high-level ACL entries using the scope-aware ACL parser.
     *
     * What:
     * Reads one ACL namespace from the filesystem.
     *
     * Why:
     * ACL inspection is required both for app-level sharing UX and for safe ACL
     * mutation flows that need to understand the current state before replacing it.
     */
    // `getAcl` reads either access or default ACL entries through the native ABI.
    getAcl(pathname, scope = 'access') {
        // Start with a modest buffer and grow only when the native side asks for more room.
        let bufferSize = INITIAL_ACL_BUFFER_SIZE;
        while (true) {
            // Allocate a fresh ACL buffer for this attempt.
            const buffer = Buffer.alloc(bufferSize);
            // Call the native ACL reader for the requested path and scope.
            const result = load({
                library: this.library,
                funcName: 'jfs_getfacl',
                retType: DataType.I32,
                paramsType: [DataType.I64, DataType.I64, DataType.String, DataType.I32, DataType.U8Array, DataType.I32],
                paramsValue: [this.threadToken, this.handle, pathname, scopeToAclType(scope), buffer, bufferSize],
            });
            // `-100` is the upstream "buffer too small" sentinel, so double and retry.
            if (result === -100) {
                bufferSize <<= 1;
                continue;
            }
            if (result < 0) {
                // Missing ACL data is a normal "no ACL present" case, not an exception.
                if (NO_ACL_ERRNOS.has(-result)) {
                    return [];
                }
                throw createNativeError('jfs_getfacl', result);
            }
            // The upstream `jfs_getfacl` implementation reports the fixed header size
            // even when it has written named entries beyond that header, so parsing
            // must use the full allocated buffer rather than the reported byte count.
            const entries = parseAclEntries(buffer, buffer.length, scope);
            // Raw default ACL reads need one extra semantic normalization step to align
            // with the Java CLI expectation after `setfacl -k`.
            return scope === 'default' ? normalizeDefaultAclEntries(entries) : entries;
        }
    }
    /**
     * How:
     * The method serializes the supplied ACL entries into the exact write-side
     * buffer layout expected by `jfs_setfacl` and then forwards that payload to
     * the native ACL mutation symbol for the requested scope.
     *
     * What:
     * Replaces one ACL namespace on the target path.
     *
     * Why:
     * Sharing workflows need an explicit ACL replacement primitive so higher
     * layers can materialize the policy they decided on into filesystem state.
     */
    // `setAcl` writes one full access or default ACL set.
    setAcl(pathname, entries, scope = 'access') {
        // Keep only the ACL entries that belong to the requested namespace.
        const scopedEntries = entries.filter((entry) => entry.scope === scope);
        // Start from caller-provided entries and normalize them toward Java SDK semantics.
        const normalizedEntries = [...scopedEntries];
        if (normalizedEntries.length > 0) {
            // The current mode bits are the fallback source for missing base ACL entries.
            const currentStat = this.stat(pathname);
            // Derive owner/group/other permissions from the existing path mode.
            const baseEntries = buildBaseEntriesFromPermissions(scope, currentStat.permissions);
            // Named principals require a mask entry in the Java ACL transformation rules.
            const hasNamedEntries = normalizedEntries.some((entry) => typeof entry.name === 'string' && entry.name.length > 0);
            // Detect which base ACL entry kinds the caller already supplied explicitly.
            const hasBaseUser = normalizedEntries.some((entry) => entry.type === 'user' && !entry.name);
            const hasBaseGroup = normalizedEntries.some((entry) => entry.type === 'group' && !entry.name);
            const hasBaseOther = normalizedEntries.some((entry) => entry.type === 'other');
            const hasMask = normalizedEntries.some((entry) => entry.type === 'mask');
            // Default ACLs inherit missing base user/group/other entries from the current access baseline.
            if (scope === 'default') {
                if (!hasBaseUser) {
                    normalizedEntries.push(baseEntries[0]);
                }
                if (!hasBaseGroup) {
                    normalizedEntries.push(baseEntries[1]);
                }
                if (!hasBaseOther) {
                    normalizedEntries.push(baseEntries[2]);
                }
            }
            // Access ACLs also need a base group entry when the caller wants named sharing semantics.
            if (scope === 'access' && hasNamedEntries && !hasBaseGroup) {
                normalizedEntries.push(baseEntries[1]);
            }
            // Named entries are maskable, so add a mask automatically when one is required and omitted.
            if (hasNamedEntries && !hasMask) {
                // The effective mask is the union of the owning-group permissions and all named principal permissions.
                const maskPermission = normalizedEntries.reduce((union, entry) => {
                    if (entry.type === 'group' || (typeof entry.name === 'string' && entry.name.length > 0)) {
                        return union | entry.permission;
                    }
                    return union;
                }, 0);
                normalizedEntries.push({
                    scope,
                    type: 'mask',
                    permission: normalizeAclPermission(maskPermission),
                    symbolicPermission: '',
                });
            }
        }
        // Serialize the normalized entries into the native write-side wire format.
        const buffer = encodeAclEntries(normalizedEntries);
        // Send the packed ACL replacement payload to JuiceFS.
        callNative({
            library: this.library,
            funcName: 'jfs_setfacl',
            retType: DataType.I32,
            paramsType: [DataType.I64, DataType.I64, DataType.String, DataType.I32, DataType.U8Array, DataType.I32],
            paramsValue: [this.threadToken, this.handle, pathname, scopeToAclType(scope), buffer, buffer.length],
        });
    }
    /**
     * How:
     * The method writes a 12-byte empty ACL header with all base permissions set
     * to `-1` and zero named entries, matching the upstream Java implementation's
     * `removeAclInternal` helper.
     *
     * What:
     * Clears one ACL namespace from the target path.
     *
     * Why:
     * Cleanup and rollback flows need a direct way to remove access or default
     * ACLs without having to synthesize a replacement ruleset manually.
     */
    // Removing an ACL is encoded as an empty ACL payload, matching the Java SDK.
    removeAcl(pathname, scope = 'access') {
        // The Java SDK removes ACLs by writing a fixed-size "all unset" ACL header.
        const buffer = Buffer.alloc(12);
        // Mark the unnamed owner, group, other, and mask permissions as absent.
        buffer.writeInt16LE(-1, 0);
        buffer.writeInt16LE(-1, 2);
        buffer.writeInt16LE(-1, 4);
        buffer.writeInt16LE(-1, 6);
        // Clearing ACLs means there are no named users or groups in the payload.
        buffer.writeUInt16LE(0, 8);
        buffer.writeUInt16LE(0, 10);
        try {
            // Ask JuiceFS to replace the target ACL scope with the empty payload.
            callNative({
                library: this.library,
                funcName: 'jfs_setfacl',
                retType: DataType.I32,
                paramsType: [DataType.I64, DataType.I64, DataType.String, DataType.I32, DataType.U8Array, DataType.I32],
                paramsValue: [this.threadToken, this.handle, pathname, scopeToAclType(scope), buffer, buffer.length],
            });
        }
        catch (error) {
            // Missing ACL data is already equivalent to "removed", so swallow that case.
            if (typeof error === 'object' &&
                error &&
                'errno' in error &&
                NO_ACL_ERRNOS.has(error.errno)) {
                return;
            }
            throw error;
        }
    }
    /**
     * How:
     * The method allocates one reusable buffer, asks JuiceFS to fill that buffer
     * with a packed chunk of directory entries, parses those entries sequentially
     * with a moving cursor, reads the trailing continuation metadata to determine
     * whether more entries remain, and repeats until the native side reports that
     * the listing is complete. After all chunks are collected, the method sorts
     * the combined entries and either returns names only or full detailed entries
     * based on the caller's `detail` option.
     *
     * What:
     * Directory listing with optional detailed metadata.
     *
     * Why:
     * Listing is the most algorithmic operation in the bridge because the native
     * ABI returns packed byte chunks plus continuation state rather than a ready
     * made JavaScript array.
     */
    // `listdir` is the most algorithmic method because the native API streams packed chunks.
    listdir(pathname, options = {}) {
        // `detail` controls whether callers want names only or full metadata entries.
        const detail = options.detail ?? false;
        // Buffer size is caller-tunable but defaults to a moderate chunk size.
        const bufferSize = options.bufferSize ?? DEFAULT_BUFFER_SIZE;
        // Collect parsed entries here across one or more native chunks.
        const entries = [];
        // Reuse the same buffer object for each native chunk read.
        const buffer = Buffer.alloc(bufferSize);
        // The first call uses the primary filesystem handle; continuation calls may replace it.
        let continuationHandle = this.handle;
        // The offset tells JuiceFS how many entries were already consumed.
        let offset = 0;
        while (true) {
            // Ask JuiceFS to write the next chunk of packed entries into the buffer.
            const bytesWritten = callNative({
                library: this.library,
                funcName: 'jfs_listdir',
                retType: DataType.I32,
                paramsType: [DataType.I64, DataType.I64, DataType.String, DataType.I64, DataType.U8Array, DataType.I32],
                paramsValue: [this.threadToken, continuationHandle, pathname, offset, buffer, bufferSize],
            });
            // Parse one packed entry at a time from the returned byte region.
            let cursor = 0;
            while (cursor < bytesWritten) {
                const parsed = parseListDirEntry(buffer, cursor);
                entries.push(parsed.entry);
                cursor = parsed.nextOffset;
            }
            // After the packed entries, JuiceFS writes a `remaining` marker.
            const remaining = buffer.readUInt32BE(cursor);
            if (remaining === 0) {
                // No entries remain, so the listing is complete.
                break;
            }
            // Otherwise, JuiceFS provides a continuation handle for the next chunk.
            continuationHandle = buffer.readUInt32BE(cursor + 4);
            // Offset becomes the count of entries already consumed.
            offset = entries.length;
        }
        // Sorting stabilizes results across chunk boundaries.
        const sorted = entries.sort((left, right) => left.name.localeCompare(right.name));
        if (!detail) {
            // Names-only mode is the lighter-weight result expected by many callers.
            return sorted.map((entry) => entry.name);
        }
        // Detailed mode preserves the parsed stat payloads.
        return sorted;
    }
}
