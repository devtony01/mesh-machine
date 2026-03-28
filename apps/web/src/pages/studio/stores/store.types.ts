export type StoreUpdater<T> = T | ((value: T) => T);

export type ListParams = Record<string, unknown>;
