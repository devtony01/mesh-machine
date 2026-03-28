import type { BatchStrategy, GroupBatch, GroupedEntry } from './batch.types';
import type { RedisStreamEntry } from '../../types';
import { isArray } from 'lodash';

const extractPriority = (entry: RedisStreamEntry): number => {
  if (!isArray(entry) || entry.length < 2) {
    return 0;
  }

  const fields = entry[1] as string[];
  if (!isArray(fields)) {
    return 0;
  }

  for (let i = 0; i < fields.length; i += 2) {
    if (fields[i] === 'priority') {
      const value = Number.parseInt(fields[i + 1], 10);
      return Number.isNaN(value) ? 0 : value;
    }
  }

  return 0;
};

/**
 * Emits batches by count and sorts entries by priority (desc).
 */
export class PriorityBatchStrategy implements BatchStrategy {
  private maxBatchSize: number;
  private buffers = new Map<string, GroupedEntry[]>();

  /**
   * @param maxBatchSize Max entries per group before emitting.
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
      buffer.sort((a, b) => extractPriority(b.entry) - extractPriority(a.entry));
      this.buffers.set(entry.groupKey, []);
      return [{ groupKey: entry.groupKey, entries: buffer }];
    }

    return [];
  }

  flush(): GroupBatch[] {
    const batches: GroupBatch[] = [];

    for (const [groupKey, entries] of this.buffers) {
      if (entries.length > 0) {
        entries.sort((a, b) => extractPriority(b.entry) - extractPriority(a.entry));
        batches.push({ groupKey, entries });
      }
    }

    this.buffers.clear();
    return batches;
  }
}
