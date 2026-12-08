/* Several Stockfish workers sharing one queue. A game review is a list of
   independent positions, so searching a few at once on separate workers is far
   faster than one worker with many threads: thread scaling inside a single
   WASM search is poor, while separate searches scale almost linearly.

   Jobs may name a lane (a preferred worker). A review gives each worker a run
   of consecutive positions, so its hash table already holds most of the next
   position's tree. Idle workers steal from the end of the longest lane. */
import { Engine, type Analysis, type AnalyzeOptions } from "./Engine";
import { currentFlavor } from "./strength";

type Job = {
  fen: string;
  options: AnalyzeOptions;
  lane?: number;
  resolve: (a: Analysis) => void;
  reject: (e: unknown) => void;
};

const cores = () =>
  typeof navigator === "undefined" ? 2 : navigator.hardwareConcurrency || 2;

/** How many workers and threads each, leaving a core for the page. */
export function poolShape() {
  const spare = Math.max(1, cores() - 1);
  const memory =
    typeof navigator === "undefined"
      ? 8
      : ((navigator as { deviceMemory?: number }).deviceMemory ?? 8);
  // The Max network is ~95 MB per worker; keep the count low for it and on
  // small devices.
  const cap = currentFlavor() === "full" || memory <= 4 ? 2 : 6;
  // One thread per worker is the most work per core for short searches.
  const workers = Math.max(1, Math.min(cap, spare));
  return { workers, threads: Math.max(1, Math.floor(spare / workers)) };
}

export class EnginePool {
  private engines: Engine[] = [];
  private busy: boolean[] = [];
  private queue: Job[] = [];
  private epoch = 0;
  constructor(shape = poolShape(), hash = 32) {
    for (let i = 0; i < shape.workers; i++) {
      this.engines.push(new Engine({ threads: shape.threads, hash }));
      this.busy.push(false);
    }
  }
  get size() {
    return this.engines.length;
  }
  get mode() {
    return this.engines[0]?.mode ?? "Loading";
  }
  analyze(
    fen: string,
    options: AnalyzeOptions & { lane?: number } = {},
  ): Promise<Analysis> {
    const { lane, ...rest } = options;
    return new Promise((resolve, reject) => {
      this.queue.push({ fen, options: rest, lane, resolve, reject });
      this.pump();
    });
  }
  /** Boot every worker now so the first searches don't wait on startup. */
  warm() {
    for (const e of this.engines)
      void e
        .analyze("8/8/8/8/8/8/k7/K7 w - - 0 1", { depth: 1 })
        .catch(() => {});
  }
  private next(worker: number): Job | undefined {
    // Jobs without a lane are follow-up checks the review is waiting on right
    // now (a sacrifice's alternatives), so they go before queued positions.
    let index = this.queue.findIndex((j) => j.lane === undefined);
    if (index < 0)
      index = this.queue.findIndex((j) => j.lane! % this.engines.length === worker);
    if (index < 0) {
      // Steal the last job of the busiest lane, keeping each lane contiguous.
      const counts = new Map<number, number>();
      for (const j of this.queue)
        counts.set(j.lane!, (counts.get(j.lane!) ?? 0) + 1);
      const busiest = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
      for (let i = this.queue.length - 1; i >= 0; i--)
        if (this.queue[i].lane === busiest) {
          index = i;
          break;
        }
    }
    return index < 0 ? undefined : this.queue.splice(index, 1)[0];
  }
  private pump() {
    for (let i = 0; i < this.engines.length && this.queue.length; i++) {
      if (this.busy[i]) continue;
      const job = this.next(i);
      if (!job) continue;
      const epoch = this.epoch;
      this.busy[i] = true;
      this.engines[i]
        .analyze(job.fen, job.options)
        .then(job.resolve, job.reject)
        .finally(() => {
          if (epoch === this.epoch) this.busy[i] = false;
          this.pump();
        });
    }
  }
  stop() {
    this.epoch++;
    const pending = this.queue;
    this.queue = [];
    pending.forEach((j) =>
      j.reject(new DOMException("Search superseded", "AbortError")),
    );
    this.engines.forEach((e) => e.stop());
    this.busy = this.busy.map(() => false);
  }
  dispose() {
    this.stop();
    this.engines.forEach((e) => e.dispose());
  }
}
