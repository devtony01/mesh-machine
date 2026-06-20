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
export declare class JuiceFSError extends Error {
    readonly errno: number;
    readonly functionName: string;
    constructor(message: string, errno: number, functionName: string);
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
export declare const createNativeError: (functionName: string, nativeCode: number) => JuiceFSError;
//# sourceMappingURL=errors.d.ts.map