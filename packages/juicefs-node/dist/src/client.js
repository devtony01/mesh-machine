// Algorithm:
// 1. Accept a logical JuiceFS volume name plus package options.
// 2. Construct the low-level native bridge exactly once.
// 3. Guard all public methods against use-after-close.
// 4. Expose filesystem operations in Node-friendly terms rather than raw FFI calls.
//
// First principles:
// - Application code wants filesystem semantics such as `stat`, `mkdir`, and `listdir`.
// - The FFI bridge should stay isolated so callers do not reason about ABI details.
// - Lifecycle matters because the native layer owns a handle that must be closed.
//
// Reductive:
// - Do not let the public client leak raw `ffi-rs` calls.
// - Do not make each API route understand packed native buffers.
//
// Inductive:
// - We need a stateful client object.
// - We need a single "closed" guard.
// - We need one method per filesystem operation we expect the app to call.
//
// Deductive:
// - If the native bridge is the only place that knows the ABI, then the client can stay
//   focused on filesystem behavior and lifecycle invariants.
import { JuiceFSError } from './errors.js';
import { JuiceFSNativeBridge } from './native.js';
/**
 * How:
 * This class accepts application-facing filesystem requests and forwards them
 * to the lower-level bridge that understands the JuiceFS shared-library ABI.
 *
 * What:
 * The high-level Node client for JuiceFS.
 *
 * Why:
 * The rest of the application should reason about filesystem operations, not
 * FFI loading, packed buffers, or native return-code handling.
 */
// This is the primary package entry point that higher-level app code should use.
export class JuiceFSClient {
    name;
    options;
    // The native bridge owns the actual shared-library handle and all ABI calls.
    native;
    // This flag prevents any further use once the native handle has been terminated.
    closed = false;
    constructor(
    // The JuiceFS volume name is part of the logical client identity.
    name, 
    // Options carry library location, metadata backend, identity context, and tuning knobs.
    options) {
        this.name = name;
        this.options = options;
        // Construct the low-level bridge immediately so invalid configuration fails early.
        this.native = new JuiceFSNativeBridge(name, options);
    }
    /**
     * How:
     * The method first checks whether shutdown already happened. If it did, the
     * method returns immediately and treats repeated teardown as a no-op. If it
     * did not, the method marks the client as closed before calling into the
     * native bridge so that any later call path fails fast in JavaScript rather
     * than reaching the shared library after the handle is gone.
     *
     * What:
     * The explicit lifecycle terminator for the high-level JuiceFS client.
     *
     * Why:
     * The native SDK owns a real session handle, and JavaScript garbage
     * collection does not provide a deterministic moment to close that handle.
     * Explicit teardown keeps resource ownership predictable and prevents
     * use-after-close bugs from being deferred into the FFI layer.
     */
    // Explicit close is required because the Go SDK keeps state behind the native handle.
    close() {
        // Duplicate closes are harmless and should not throw.
        if (this.closed) {
            return;
        }
        // Mark closed before delegating so any re-entrant call also sees the closed state.
        this.closed = true;
        // Terminate the native handle and release SDK-side resources.
        this.native.close();
    }
    /**
     * How:
     * The client validates that the instance is still open, then hands the exact
     * pathname to the native bridge. The bridge performs the ABI call, allocates
     * the temporary native output buffer, and parses the packed stat bytes into a
     * regular JavaScript object before returning it here unchanged.
     *
     * What:
     * The standard metadata lookup primitive that follows symlinks and returns
     * parsed file information.
     *
     * Why:
     * Most application code needs the metadata of the target object rather than
     * the symlink object itself, so `stat` is the default metadata operation
     * exposed by the client surface.
     */
    // `stat` is the default metadata operation because most callers want target metadata.
    stat(pathname) {
        // Every public filesystem call first checks that the client is still alive.
        this.assertOpen();
        // Delegate the real native call to the bridge and return the parsed result unchanged.
        return this.native.stat(pathname);
    }
    /**
     * How:
     * The method follows the same lifecycle guard and delegation pattern as
     * `stat`, but it intentionally selects the bridge method that calls the
     * non-dereferencing native symbol. That means the returned metadata belongs
     * to the link entry itself when the path is a symlink.
     *
     * What:
     * The symlink-preserving metadata lookup primitive for a path.
     *
     * Why:
     * Some filesystem workflows need to inspect link metadata directly, such as
     * tooling that displays or audits symlinks rather than the targets they point
     * to.
     */
    // `lstat` preserves symlink semantics for file-manager and maintenance use cases.
    lstat(pathname) {
        this.assertOpen();
        return this.native.lstat(pathname);
    }
    /**
     * How:
     * The method intentionally reuses `stat` instead of maintaining a second path
     * existence implementation. If the delegated `stat` succeeds, the method
     * returns `true`. If the delegated call throws a typed JuiceFS error for
     * `ENOENT`, the method translates only that specific case to `false`. Every
     * other exception is treated as a real failure and rethrown unchanged.
     *
     * What:
     * A convenience boolean existence check built on top of `stat`.
     *
     * Why:
     * Reusing `stat` keeps existence semantics aligned with the same metadata
     * truth source the rest of the package uses. That avoids subtle drift between
     * "path exists" and "path can be stat'ed" behavior.
     */
    // `exists` is intentionally implemented in terms of `stat` so it reuses the same truth source.
    exists(pathname) {
        this.assertOpen();
        try {
            // If `stat` succeeds, the path exists.
            this.native.stat(pathname);
            return true;
        }
        catch (error) {
            // ENOENT is the only normal false condition we swallow.
            if (error instanceof JuiceFSError && error.errno === 2) {
                return false;
            }
            // Every other failure is real and should propagate.
            throw error;
        }
    }
    /**
     * How:
     * The client first enforces the open-state invariant, then forwards the raw
     * pathname and permission mode to the bridge's direct `mkdir` primitive. The
     * bridge preserves non-recursive behavior, so parent existence remains part
     * of the operation contract instead of being hidden by the high-level API.
     *
     * What:
     * Single-directory creation without implicit parent creation.
     *
     * Why:
     * The package needs both strict and recursive creation semantics. Keeping
     * strict `mkdir` explicit preserves the classic POSIX behavior and makes
     * missing-parent failures visible when that distinction matters.
     */
    // `mkdir` keeps parent-creation semantics explicit.
    mkdir(pathname, mode = 0o777) {
        this.assertOpen();
        // Delegate to the direct native mkdir call.
        this.native.mkdir(pathname, mode);
    }
    /**
     * How:
     * The method validates lifecycle state, then forwards the pathname, mode, and
     * `existOk` preference to the bridge's recursive creation primitive. The
     * bridge handles the actual "mkdir -p" style traversal so the client does not
     * have to manually walk and probe the path segment by segment.
     *
     * What:
     * Recursive directory creation with optional "already exists" tolerance.
     *
     * Why:
     * Many application workflows need to materialize nested directory trees in a
     * single call. Delegating that behavior to the native layer is simpler and
     * more correct than recreating it in JavaScript.
     */
    // `makedirs` is the "mkdir -p" convenience for app workflows.
    makedirs(pathname, mode = 0o777, existOk = false) {
        this.assertOpen();
        // Preserve the caller's `existOk` preference instead of silently forcing it.
        this.native.makedirs(pathname, mode, existOk);
    }
    /**
     * How:
     * The method validates that the client is still open and then passes the path
     * unchanged to the bridge's file-removal primitive. The bridge owns the ABI
     * call and error translation, so this layer stays focused on lifecycle and
     * API shape.
     *
     * What:
     * Single-path file deletion for non-directory targets.
     *
     * Why:
     * Destructive operations should remain explicit. File deletion, empty-folder
     * deletion, and recursive deletion have different semantics and risk, so they
     * stay as separate methods.
     */
    // File deletion stays distinct from directory deletion to preserve destructive clarity.
    remove(pathname) {
        this.assertOpen();
        this.native.remove(pathname);
    }
    /**
     * How:
     * The method performs the standard open-state guard, then delegates to the
     * bridge's `rmdir` primitive, which preserves the native requirement that the
     * directory be empty.
     *
     * What:
     * POSIX-style empty-directory deletion.
     *
     * Why:
     * Empty-directory removal is semantically narrower and safer than recursive
     * deletion. Keeping it distinct mirrors standard filesystem APIs and makes
     * intent visible at the call site.
     */
    // Empty-directory deletion mirrors POSIX `rmdir`.
    rmdir(pathname) {
        this.assertOpen();
        this.native.rmdir(pathname);
    }
    /**
     * How:
     * The method checks lifecycle state and then forwards the path to the bridge's
     * recursive deletion primitive, which is responsible for performing the broad
     * native removal operation.
     *
     * What:
     * Recursive path deletion for directories or trees.
     *
     * Why:
     * Recursive deletion is the broadest and riskiest removal operation on the
     * client surface, so it needs a dedicated method instead of being hidden
     * behind a generic remove call.
     */
    // Recursive deletion is kept separate because it is meaningfully more dangerous.
    rmr(pathname) {
        this.assertOpen();
        this.native.removeRecursive(pathname);
    }
    /**
     * How:
     * The client validates lifecycle state and then forwards both the source path
     * and destination path directly to the bridge's rename primitive. No extra
     * JavaScript path manipulation happens here because the native filesystem is
     * the authoritative place for rename semantics.
     *
     * What:
     * Move-or-rename within the same filesystem surface.
     *
     * Why:
     * Rename and move are the same underlying filesystem primitive in this API,
     * so the high-level client preserves that model instead of splitting them into
     * separate synthetic operations.
     */
    // Rename and move are the same primitive at the filesystem level.
    rename(oldPathname, newPathname) {
        this.assertOpen();
        this.native.rename(oldPathname, newPathname);
    }
    /**
     * How:
     * The method performs the open-state check, then forwards the path and target
     * size directly to the bridge's truncation primitive. The native layer
     * performs the actual file-length mutation.
     *
     * What:
     * In-place file size mutation through truncation.
     *
     * Why:
     * Shrinking or expanding a file is a basic filesystem capability, and it is
     * better expressed directly than forcing callers to recreate files just to
     * change their length.
     */
    // Truncation lets higher layers reset file size without recreating the path.
    truncate(pathname, size) {
        this.assertOpen();
        this.native.truncate(pathname, size);
    }
    /**
     * How:
     * The method validates lifecycle state and passes the path plus numeric mode
     * straight to the bridge's `chmod` primitive. The mode bits remain numeric all
     * the way down because that is the natural representation the native ABI
     * expects.
     *
     * What:
     * Permission-bit mutation using POSIX-style numeric modes.
     *
     * Why:
     * Even in ACL-aware systems, mode bits remain the base access-control layer.
     * The client therefore exposes them as a first-class primitive rather than
     * hiding them behind higher-level policy abstractions.
     */
    // `chmod` exposes the coarse-grained POSIX permission-bit layer.
    chmod(pathname, mode) {
        this.assertOpen();
        this.native.chmod(pathname, mode);
    }
    /**
     * How:
     * The method first enforces the open-state invariant, then forwards the
     * numeric uid and gid unchanged to the bridge. That keeps the application's
     * stable principal mapping intact without introducing host-level name lookup
     * inside the client layer.
     *
     * What:
     * Numeric ownership mutation using uid and gid.
     *
     * Why:
     * The chosen architecture uses app-managed uid/gid allocation, so the client
     * needs a direct numeric ownership primitive instead of depending on runtime
     * host accounts or external name resolution.
     */
    // `chown` is the numeric ownership path for app-managed uid/gid workflows.
    chown(pathname, uid, gid) {
        this.assertOpen();
        this.native.chown(pathname, uid, gid);
    }
    /**
     * How:
     * The method checks lifecycle state and passes the textual owner and group
     * values through to the bridge's name-based ownership primitive without
     * attempting to translate them in JavaScript.
     *
     * What:
     * Name-based ownership mutation using textual principals.
     *
     * Why:
     * Some environments still operate in terms of textual principals, and the
     * upstream SDK supports that model, so the client keeps parity instead of
     * forcing everything through numeric ids.
     */
    // `setOwner` keeps the API usable for name-based identity flows too.
    setOwner(pathname, owner, group) {
        this.assertOpen();
        this.native.setOwner(pathname, owner, group);
    }
    /**
     * How:
     * The method captures the current time exactly once, uses that single value as
     * the fallback for any omitted timestamp field, and then forwards a complete
     * `{ atime, mtime }` payload to the bridge. This means the bridge never has to
     * reason about partial timestamp input or fill defaults on its own.
     *
     * What:
     * Updates access and modification times.
     *
     * Why:
     * Touch-like updates and metadata-preservation workflows both rely on explicit
     * timestamp control. Normalizing the input here keeps the native bridge simple
     * and ensures omitted fields resolve predictably.
     */
    // `utime` supports both explicit timestamps and "touch now" behavior.
    utime(pathname, times) {
        this.assertOpen();
        // Capture "now" once so both fields stay consistent when omitted.
        const now = Date.now();
        // Fill in missing times before delegating to the bridge.
        this.native.utime(pathname, {
            atime: times?.atime ?? now,
            mtime: times?.mtime ?? now,
        });
    }
    /**
     * How:
     * The method validates lifecycle state and forwards the path plus scope to
     * the native bridge, which performs the packed ACL read and decoding.
     *
     * What:
     * Reads one ACL namespace from a filesystem object.
     *
     * Why:
     * Higher-level sharing flows need a filesystem-native way to inspect current
     * access rules before deciding how to mutate them.
     */
    // `getAcl` exposes access and default ACL inspection without leaking wire details.
    getAcl(pathname, scope = 'access') {
        // Reject use-after-close before touching the native bridge.
        this.assertOpen();
        // Delegate the actual ACL read and decode work to the low-level bridge.
        return this.native.getAcl(pathname, scope);
    }
    /**
     * How:
     * The method enforces the open-state invariant and then delegates the
     * complete ACL replacement to the native bridge for the requested scope.
     *
     * What:
     * Replaces one ACL namespace on the target path.
     *
     * Why:
     * Filesystem sharing is policy that ultimately has to be materialized as ACL
     * state, so the high-level client needs a direct ACL mutation primitive.
     */
    // `setAcl` is the high-level ACL replacement primitive.
    setAcl(pathname, entries, scope = 'access') {
        // Enforce the client lifecycle invariant before mutating filesystem ACL state.
        this.assertOpen();
        // Delegate the scoped ACL serialization and native mutation to the bridge.
        this.native.setAcl(pathname, entries, scope);
    }
    /**
     * How:
     * The method checks lifecycle state and then delegates to the bridge's empty
     * ACL payload writer for the requested scope.
     *
     * What:
     * Clears one ACL namespace from the target path.
     *
     * Why:
     * ACL-aware flows need a direct way to remove sharing state and return an
     * object to plain owner/group/other permission semantics.
     */
    // `removeAcl` clears either the access or default ACL namespace.
    removeAcl(pathname, scope = 'access') {
        // Prevent ACL mutation after the native handle has been closed.
        this.assertOpen();
        // Delegate the empty-payload ACL removal protocol to the bridge.
        this.native.removeAcl(pathname, scope);
    }
    /**
     * How:
     * The method checks the lifecycle invariant and forwards the directory path
     * plus any listing options to the bridge. The bridge then decides whether to
     * return a cheaper names-only result or a richer entry-plus-stat result based
     * on those options.
     *
     * What:
     * Directory listing with optional detailed metadata.
     *
     * Why:
     * File-manager and picker flows need one listing primitive that can serve two
     * different cost profiles: fast names-only listing and richer metadata-aware
     * listing.
     */
    // Directory listing is the core primitive needed by file-manager and picker surfaces.
    listdir(pathname, options) {
        this.assertOpen();
        return this.native.listdir(pathname, options);
    }
    /**
     * How:
     * The method inspects the single `closed` flag and throws immediately when the
     * client has already been shut down. That prevents every public method from
     * duplicating the same lifecycle error logic inline.
     *
     * What:
     * The shared lifecycle invariant check for all public methods.
     *
     * Why:
     * A single guard is clearer than scattering lifecycle checks everywhere, and
     * failing fast in JavaScript is safer than letting invalid calls reach the
     * native layer first.
     */
    // This private invariant check stops use-after-close bugs before they reach the FFI layer.
    assertOpen() {
        if (this.closed) {
            throw new Error(`JuiceFS client "${this.name}" is closed`);
        }
    }
}
export default JuiceFSClient;
