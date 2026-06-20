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
export {};
