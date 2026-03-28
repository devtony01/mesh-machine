import type { BatchStrategy, GroupBatch, GroupedEntry } from './batch.types';

/**
 * Emits a batch when either a count or interval threshold is reached.
 */
export class CountOrIntervalBatchStrategy implements BatchStrategy {
  private maxBatchSize: number;
  private intervalMs: number;
  private buffers = new Map<string, GroupedEntry[]>();
  private emit?: (batch: GroupBatch) => void;
  private timer?: NodeJS.Timeout;

  /**
   * @param maxBatchSize Max entries per group before emitting.
   * @param intervalMs Interval in milliseconds.
   */
  constructor(maxBatchSize: number, intervalMs: number) {
    this.maxBatchSize = Math.max(1, maxBatchSize);
    this.intervalMs = Math.max(1, intervalMs);
  }

  start(emit: (batch: GroupBatch) => void): void {
    this.emit = emit;
    this.timer = setInterval(() => {
      const batches = this.flush();
      for (const batch of batches) {
        this.emit?.(batch);
      }
    }, this.intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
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
