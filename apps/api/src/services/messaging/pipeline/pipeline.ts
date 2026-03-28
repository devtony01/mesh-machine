import { Readable, type ReadableOptions, type Writable, type Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

/**
 * Minimal wrapper around node streams, similar in spirit to the in-memory event bus.
 * This class does not know about Redis or messaging semantics.
 */
export class Pipeline {
  /**
   * Create a Readable from an iterable or async iterable.
   */
  public from<T>(source: Iterable<T> | AsyncIterable<T>, options?: ReadableOptions): Readable {
    return Readable.from(source, { objectMode: true, ...options });
  }

  /**
   * Run a pipeline of streams.
   */
  public async run(...streams: Array<Readable | Transform | Writable>): Promise<void> {
    await pipeline(...streams);
  }
}
