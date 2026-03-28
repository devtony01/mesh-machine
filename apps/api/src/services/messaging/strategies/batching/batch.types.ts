export type GroupedEntry<T = unknown> = {
  groupKey: string;
  entry: T;
};

export type GroupBatch<T = unknown> = {
  groupKey: string;
  entries: Array<GroupedEntry<T>>;
};

export interface BatchStrategy<T = unknown> {
  push(entry: GroupedEntry<T>): GroupBatch<T>[];
  flush(): GroupBatch<T>[];
}
