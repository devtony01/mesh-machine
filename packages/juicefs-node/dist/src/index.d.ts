/**
 * How:
 * The package root re-exports the minimal public surface from the internal
 * modules so consumers can import from one stable entry point.
 *
 * What:
 * The root module export surface.
 *
 * Why:
 * Package consumers should not need to know the internal file layout just to
 * access the client, errors, helpers, or public types.
 */
export { JuiceFSError } from './errors.js';
export { JuiceFSClient } from './client.js';
export { JuiceFSNativeBridge, getNativeThreadToken, parsePackedStat } from './native.js';
export type { JuiceFSAclEntry, JuiceFSAclEntryType, JuiceFSAclPermission, JuiceFSAclScope, JuiceFSClientOptions, JuiceFSDirEntry, JuiceFSIdentityContext, JuiceFSListDirOptions, JuiceFSStat, JuiceFSTimes, } from './types.js';
//# sourceMappingURL=index.d.ts.map