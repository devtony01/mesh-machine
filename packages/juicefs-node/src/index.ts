// Algorithm:
// 1. Re-export the public error, client, and type surface.
// 2. Keep the package entry point small so consumers can discover the API quickly.
//
// First principles:
// - Consumers need one import root.
// - Low-level helpers that are intentionally public should be surfaced here explicitly.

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
// Re-export the typed native error so callers can branch on JuiceFS failures safely.
export { JuiceFSError } from './errors.js';
// Re-export the high-level client because it is the intended entry point for most code.
export { JuiceFSClient } from './client.js';
// Re-export selected bridge helpers because they are useful for low-level diagnostics/tests.
export { JuiceFSNativeBridge, getNativeThreadToken, parsePackedStat } from './native.js';
// Re-export the package types so consumers do not have to reach into internal files.
export type {
  JuiceFSAclEntry,
  JuiceFSAclEntryType,
  JuiceFSAclPermission,
  JuiceFSAclScope,
  JuiceFSClientOptions,
  JuiceFSDirEntry,
  JuiceFSIdentityContext,
  JuiceFSListDirOptions,
  JuiceFSStat,
  JuiceFSTimes,
} from './types.js';
