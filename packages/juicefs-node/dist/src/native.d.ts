import type { JuiceFSAclEntry, JuiceFSAclScope, JuiceFSClientOptions, JuiceFSDirEntry, JuiceFSListDirOptions, JuiceFSStat, JuiceFSTimes } from './types.js';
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
export declare const getNativeThreadToken: () => number;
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
export declare const parsePackedStat: (bytes: Uint8Array, size: number) => JuiceFSStat;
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
export declare const parseAclEntries: (bytes: Uint8Array, size: number, scope: JuiceFSAclScope) => JuiceFSAclEntry[];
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
export declare class JuiceFSNativeBridge {
    private readonly name;
    private readonly options;
    private readonly library;
    private readonly threadToken;
    private readonly handle;
    constructor(name: string, options: JuiceFSClientOptions);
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
    close(): void;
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
    stat(pathname: string): JuiceFSStat;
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
    lstat(pathname: string): JuiceFSStat;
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
    mkdir(pathname: string, mode?: number, umask?: number): void;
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
    makedirs(pathname: string, mode?: number, existOk?: boolean, umask?: number): void;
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
    remove(pathname: string): void;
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
    rmdir(pathname: string): void;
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
    removeRecursive(pathname: string): void;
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
    rename(oldPathname: string, newPathname: string): void;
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
    truncate(pathname: string, size: number): void;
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
    chmod(pathname: string, mode: number): void;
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
    chown(pathname: string, uid: number, gid: number): void;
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
    setOwner(pathname: string, owner: string, group: string): void;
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
    utime(pathname: string, times: JuiceFSTimes): void;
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
    getAcl(pathname: string, scope?: JuiceFSAclScope): JuiceFSAclEntry[];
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
    setAcl(pathname: string, entries: readonly JuiceFSAclEntry[], scope?: JuiceFSAclScope): void;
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
    removeAcl(pathname: string, scope?: JuiceFSAclScope): void;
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
    listdir(pathname: string, options?: JuiceFSListDirOptions): string[] | JuiceFSDirEntry[];
}
//# sourceMappingURL=native.d.ts.map