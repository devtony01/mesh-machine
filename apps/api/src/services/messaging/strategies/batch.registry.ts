import type { ConsumerConfig } from '../types';
import { CountBatchStrategy } from './batching/count.strategy';
import { CountOrIntervalBatchStrategy } from './batching/count.interval.strategy';
import { IntervalBatchStrategy } from './batching/interval.strategy';
import { PriorityBatchStrategy } from './batching/priority.strategy';
import type { BatchStrategy as BatchStrategyContract } from './batching/batch.types';

/**
 * Abstract base class for batch strategies with common metadata.
 */
export abstract class BatchAdapter {
  static readonly name: string;
  static readonly code: string;
  static readonly description: string;

  abstract getPolicy(config: ConsumerConfig): BatchStrategyContract;
}

/**
 * Count-only batch strategy.
 */
export class CountBatchAdapter extends BatchAdapter {
  static readonly name = 'Count';
  static readonly code = 'count';
  static readonly description = 'Flush when a per-group count threshold is reached.';

  getPolicy(config: ConsumerConfig): BatchStrategyContract {
    return new CountBatchStrategy(config.batchSize ?? 100);
  }
}

/**
 * Interval-only batch strategy.
 */
export class IntervalBatchAdapter extends BatchAdapter {
  static readonly name = 'Interval';
  static readonly code = 'interval';
  static readonly description = 'Flush on a fixed time interval.';

  getPolicy(config: ConsumerConfig): BatchStrategyContract {
    return new IntervalBatchStrategy(config.blockTimeout ?? 5000);
  }
}

/**
 * Count-or-interval batch strategy.
 */
export class CountOrIntervalBatchAdapter extends BatchAdapter {
  static readonly name = 'CountOrInterval';
  static readonly code = 'count_or_interval';
  static readonly description = 'Flush on count or time interval, whichever happens first.';

  getPolicy(config: ConsumerConfig): BatchStrategyContract {
    return new CountOrIntervalBatchStrategy(config.batchSize ?? 100, config.blockTimeout ?? 5000);
  }
}

/**
 * Priority batch strategy.
 */
export class PriorityBatchAdapter extends BatchAdapter {
  static readonly name = 'Priority';
  static readonly code = 'priority';
  static readonly description = 'Flush by count with priority ordering.';

  getPolicy(config: ConsumerConfig): BatchStrategyContract {
    return new PriorityBatchStrategy(config.batchSize ?? 100);
  }
}

/**
 * Registry of available batch strategies.
 */
export const batchAdapters = new Map<string, BatchAdapter>([
  [CountBatchAdapter.code, new CountBatchAdapter()],
  [IntervalBatchAdapter.code, new IntervalBatchAdapter()],
  [CountOrIntervalBatchAdapter.code, new CountOrIntervalBatchAdapter()],
  [PriorityBatchAdapter.code, new PriorityBatchAdapter()],
]);
