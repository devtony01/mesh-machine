import type { BatchStrategy, GroupBatch, GroupedEntry } from './batch.types';

/**
 * Emits a batch when a per-group count threshold is reached.
 */
export class CountBatchStrategy implements BatchStrategy {
  private maxBatchSize: number;
  private buffers = new Map<string, GroupedEntry[]>();

  /**
   * @param maxBatchSize Max entries per group before emitting a batch.
   */
  constructor(maxBatchSize: number) {
    this.maxBatchSize = Math.max(1, maxBatchSize);
  }

  push(entry: GroupedEntry): GroupBatch[] {
    if (!this.buffers.has(entry.groupKey)) {
      this.buffers.set(entry.groupKey, []);
    }

    const buffer = this.buffers.get(entry.groupKey)!;
    buffer.push(entry);

    if (buffer.length >= this.maxBatchSize) {
      this.buffers.set(entry.groupKey, []);
      return [{ groupKey: entry.groupKey, entries: buffer }];
    }

    return [];
  }

  flush(): GroupBatch[] {
    const batches: GroupBatch[] = [];

    for (const [groupKey, entries] of this.buffers) {
      if (entries.length > 0) {
        batches.push({ groupKey, entries });
      }
    }

    this.buffers.clear();
    return batches;
  }
}
