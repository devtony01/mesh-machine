// Algorithm:
// 1. The native JuiceFS library reports most failures as negative errno values.
// 2. JavaScript callers should not have to inspect raw numbers to understand a failure.
// 3. This file converts that native convention into a stable typed error shape.
//
// First principles:
// - The FFI layer can only be safe if every native failure is normalized once.
// - The rest of the package should reason in terms of "operation failed" rather than
//   "native function returned -2".
//
// Reductive:
// - Do not leak raw negative return codes into the public client.
// - Do not make every caller implement its own errno translation.
//
// Inductive:
// - We need one error class.
// - We need one helper that translates native negative codes into that class.
//
// Deductive:
// - If all native failures follow the negative errno convention, then a single helper
//   can normalize every low-level failure consistently.
/**
 * How:
 * The class stores the user-facing message, normalized positive errno, and the
 * native function name that failed.
 *
 * What:
 * The package's structured runtime error type.
 *
 * Why:
 * Callers need one stable error shape for branching, logging, and debugging
 * instead of a mix of raw native codes and generic JavaScript errors.
 */
// This class is the public runtime representation of a native JuiceFS failure.
export class JuiceFSError extends Error {
    errno;
    functionName;
    constructor(
    // This is the human-readable explanation we expose to Node callers.
    message, 
    // This is the positive errno value derived from the native negative return code.
    errno, 
    // This records which native function failed so debugging stays local and precise.
    functionName) {
        // Initialize the base JavaScript Error state.
        super(message);
        this.errno = errno;
        this.functionName = functionName;
        // Rename the error so logging and type inspection are explicit.
        this.name = 'JuiceFSError';
    }
}
/**
 * How:
 * The helper converts the native negative errno convention into a positive
 * errno plus a readable function-scoped error message.
 *
 * What:
 * The single native-error normalization function.
 *
 * Why:
 * Centralizing translation keeps every bridge method consistent and avoids
 * duplicating error-construction logic across the package.
 */
// This helper performs the one-step translation from native code to runtime error.
export const createNativeError = (functionName, nativeCode) => new JuiceFSError(
// The error message keeps the native function name visible.
`${functionName} failed with errno ${Math.abs(nativeCode)}`, 
// The Go SDK returns negative errno values, so we flip the sign here.
Math.abs(nativeCode), 
// Preserve the failed native function for debugging and telemetry.
functionName);
