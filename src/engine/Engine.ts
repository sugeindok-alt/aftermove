import { parseInfo } from "./protocol";
import type { EngineLine } from "./protocol";
import { currentFlavor, engineFile, type EngineFlavor } from "./strength";
export type Analysis = {
  fen: string;
  bestmove: string;
  lines: EngineLine[];
  depth: number;
};
export type AnalyzeOptions = {
  depth?: number;
  multiPv?: number;
  infinite?: boolean;
  movetime?: number;
  nodes?: number;
  searchMoves?: string[];
  clearHash?: boolean;
  onInfo?: (lines: EngineLine[]) => void;
};
const abort = () => new DOMException("Search superseded", "AbortError");
type Active = {
  id: number;
  fen: string;
  lines: Map<number, EngineLine>;
  cancelled: boolean;
  onInfo?: AnalyzeOptions["onInfo"];
  resolve: (a: Analysis) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout> | undefined;
};
export class Engine {
  private worker?: Worker;
  private ready?: Promise<void>;
  private chain: Promise<unknown> = Promise.resolve();
  private active?: Active;
  private epoch = 0;
  private sequence = 0;
  private disposed = false;
  private listeners = new Set<(line: string) => void>();
  mode = "Loading";
  /** The build the running worker was started with. */
  private booted?: EngineFlavor;
  /**
   * Full game reviews can use more cores than the live analysis board.
   * Without a fixed `flavor` the engine follows the user's strength setting.
   */
  constructor(
    private options: { threads?: number; hash?: number; flavor?: EngineFlavor } = {},
  ) {}
  private wanted(): EngineFlavor {
    return this.options.flavor ?? currentFlavor();
  }
  private command(s: string) {
    this.worker?.postMessage(s);
  }
  /** Rejects pending startup waits when the worker crashes before replying. */
  private bootFailures = new Set<(e: Error) => void>();
  private waitFor(token: string, timeout = 20000) {
    return new Promise<void>((resolve, reject) => {
      const done = () => {
        clearTimeout(timer);
        this.listeners.delete(fn);
        this.bootFailures.delete(fail);
      };
      const timer = setTimeout(() => {
        done();
        reject(new Error(`Stockfish did not respond (${token}).`));
      }, timeout);
      const fn = (s: string) => {
        if (s === token) {
          done();
          resolve();
        }
      };
      const fail = (e: Error) => {
        done();
        reject(e);
      };
      this.listeners.add(fn);
      this.bootFailures.add(fail);
    });
  }
  private async boot(single: boolean, flavor: EngineFlavor) {
    if (this.disposed) throw abort();
    this.booted = flavor;
    this.mode = flavor === "full" ? "Downloading Max engine…" : "Loading";
    this.worker = new Worker(
      `${import.meta.env.BASE_URL}engine/${engineFile(flavor, single)}`,
    );
    this.worker.onmessage = (e) =>
      String(e.data)
        .split("\n")
        .forEach((line) => this.receive(line.trim()));
    this.worker.onerror = (event) => {
      event.preventDefault();
      // Fail startup immediately so init() can fall back to the single-threaded build.
      for (const fail of [...this.bootFailures])
        fail(new Error("Stockfish worker failed to start."));
      if (this.active) {
        this.active.reject(
          new Error("Stockfish worker failed. Reload to restart the engine."),
        );
        clearTimeout(this.active.timer);
        this.active = undefined;
      }
    };
    // The full network is ~95 MB, so give the first download time to finish.
    const uci = this.waitFor("uciok", flavor === "full" ? 240000 : 20000);
    this.command("uci");
    await uci;
    const threads = single
      ? 1
      : Math.max(
          1,
          Math.min(
            this.options.threads ?? 2,
            navigator.hardwareConcurrency || 2,
          ),
        );
    this.command(`setoption name Threads value ${threads}`);
    this.command(`setoption name Hash value ${this.options.hash ?? 32}`);
    const ready = this.waitFor("readyok");
    this.command("isready");
    await ready;
    this.mode =
      (flavor === "full" ? "Max · " : "") +
      (threads === 1 ? "Single thread" : `${threads} threads`);
  }
  private init() {
    // Switching between Standard and Max restarts the worker on the next search.
    if (this.ready && this.booted !== this.wanted()) {
      this.worker?.terminate();
      this.worker = undefined;
      this.ready = undefined;
    }
    return (this.ready ??= (async () => {
      const isolated = !!globalThis.crossOriginIsolated,
        flavor = this.wanted();
      // Threaded first, then single-threaded; if Max can't start, use Standard.
      const attempts: [boolean, EngineFlavor][] = [];
      for (const f of flavor === "full" ? (["full", "lite"] as const) : (["lite"] as const)) {
        if (isolated) attempts.push([false, f]);
        attempts.push([true, f]);
      }
      let failure: unknown;
      for (const [single, f] of attempts) {
        try {
          await this.boot(single, f);
          if (f !== flavor) this.mode = "Max unavailable · " + this.mode;
          return;
        } catch (e) {
          failure = e;
          this.worker?.terminate();
          if (this.disposed) throw e;
        }
      }
      throw failure;
    })().catch((e) => {
      this.ready = undefined;
      throw e;
    }));
  }
  private receive(line: string) {
    for (const listener of this.listeners) listener(line);
    const current = this.active;
    if (!current) return;
    if (line.startsWith("info ") && !current.cancelled) {
      const info = parseInfo(line, current.fen.split(" ")[1] as "w" | "b");
      if (info) {
        current.lines.set(info.multiPv, info);
        current.onInfo?.(
          [...current.lines.values()].sort((a, b) => a.multiPv - b.multiPv),
        );
      }
    }
    if (line.startsWith("bestmove ")) {
      clearTimeout(current.timer);
      this.active = undefined;
      const lines = [...current.lines.values()].sort(
        (a, b) => a.multiPv - b.multiPv,
      );
      if (current.cancelled) current.reject(abort());
      else
        current.resolve({
          fen: current.fen,
          bestmove: line.split(" ")[1],
          lines,
          depth: lines[0]?.depth || 0,
        });
    }
  }
  /** Invalidate pending jobs; drain bestmove before any subsequent position command. */
  stop() {
    this.epoch++;
    if (this.active && !this.active.cancelled) {
      this.active.cancelled = true;
      this.command("stop");
    }
  }
  analyze(fen: string, options: AnalyzeOptions = {}): Promise<Analysis> {
    const epoch = this.epoch,
      id = ++this.sequence;
    const task = this.chain
      .catch(() => {})
      .then(async () => {
        if (epoch !== this.epoch || this.disposed) throw abort();
        await this.init();
        if (epoch !== this.epoch || this.disposed) throw abort();
        this.command(`setoption name MultiPV value ${options.multiPv || 1}`);
        if (options.clearHash) this.command("setoption name Clear Hash");
        return new Promise<Analysis>((resolve, reject) => {
          this.active = {
            id,
            fen,
            lines: new Map(),
            cancelled: false,
            onInfo: options.onInfo,
            resolve,
            reject,
            timer: options.infinite
              ? undefined
              : setTimeout(() => {
                  this.command("stop");
                  const current = this.active;
                  this.active = undefined;
                  this.worker?.terminate();
                  this.ready = undefined;
                  current?.reject(
                    new Error("Engine search timed out. Try a lower depth."),
                  );
                }, 300000),
          };
          this.command(`position fen ${fen}`);
          // Limits combine: Stockfish stops at whichever is reached first.
          const limits: string[] = [];
          if (options.nodes) limits.push(`nodes ${Math.max(1, Math.round(options.nodes))}`);
          if (options.depth) limits.push(`depth ${options.depth}`);
          if (options.movetime) limits.push(`movetime ${Math.max(1, Math.round(options.movetime))}`);
          const limit = options.infinite
            ? "infinite"
            : limits.length
              ? limits.join(" ")
              : "depth 16";
          this.command(
            `go ${limit}${options.searchMoves?.length ? ` searchmoves ${options.searchMoves.join(" ")}` : ""}`,
          );
        });
      });
    this.chain = task;
    return task;
  }
  dispose() {
    this.disposed = true;
    this.stop();
    this.worker?.terminate();
    if (this.active) {
      clearTimeout(this.active.timer);
      this.active.reject(abort());
      this.active = undefined;
    }
    this.listeners.clear();
  }
}
