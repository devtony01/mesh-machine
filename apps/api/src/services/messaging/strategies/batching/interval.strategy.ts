import type { BatchStrategy, GroupBatch, GroupedEntry } from './batch.types';

/**
 * Emits batches on a fixed time interval.
 */
export class IntervalBatchStrategy implements BatchStrategy {
  private intervalMs: number;
  private buffers = new Map<string, GroupedEntry[]>();
  private emit?: (batch: GroupBatch) => void;
  private timer?: NodeJS.Timeout;

  /**
   * @param intervalMs Interval in milliseconds.
   */
  constructor(intervalMs: number) {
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

    this.buffers.get(entry.groupKey)!.push(entry);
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
