import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import path from "node:path";
import { parseInfo, type EngineLine } from "../src/engine/protocol";
import type { Analysis, AnalyzeOptions } from "../src/engine/Engine";
/** Node calibration uses the exact same pinned WASM/network as browser play. */
export class NodeEngine {
  private child: ChildProcessWithoutNullStreams;
  private ready: Promise<void>;
  private listeners = new Set<(line: string) => void>();
  private chain: Promise<unknown> = Promise.resolve();
  private stderr = "";
  constructor(root: string, threads = 1) {
    const file = path.join(
      root,
      "node_modules/stockfish/bin",
      `stockfish-19-lite${threads === 1 ? "-single" : ""}.js`,
    );
    this.child = spawn(process.execPath, [file], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    this.child.stderr.on("data", (chunk) => {
      this.stderr = (this.stderr + chunk).slice(-2000);
    });
    createInterface({ input: this.child.stdout }).on("line", (line) =>
      this.listeners.forEach((fn) => fn(line.trim())),
    );
    this.ready = (async () => {
      await this.request("uci", "uciok");
      this.send(`setoption name Threads value ${threads}`);
      this.send("setoption name Hash value 64");
      await this.request("isready", "readyok");
    })();
  }
  private send(command: string) {
    this.child.stdin.write(command + "\n");
  }
  private request(command: string, answer: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.listeners.delete(fn);
        reject(new Error(`Node Stockfish timeout: ${command}. ${this.stderr}`));
      }, 30000);
      const fn = (line: string) => {
        if (line === answer) {
          clearTimeout(timeout);
          this.listeners.delete(fn);
          resolve();
        }
      };
      this.listeners.add(fn);
      this.send(command);
    });
  }
  analyze(fen: string, options: AnalyzeOptions = {}): Promise<Analysis> {
    const task = this.chain
      .catch(() => {})
      .then(async () => {
        await this.ready;
        const lines = new Map<number, EngineLine>();
        this.send(`setoption name MultiPV value ${options.multiPv || 1}`);
        if (options.clearHash) this.send("setoption name Clear Hash");
        return new Promise<Analysis>((resolve, reject) => {
          const timer = setTimeout(() => {
            this.listeners.delete(fn);
            this.stop();
            reject(new Error("Calibration search timed out. " + this.stderr));
          }, 300000);
          const fn = (line: string) => {
            if (line.startsWith("info ")) {
              const info = parseInfo(line, fen.split(" ")[1] as "w" | "b");
              if (info) lines.set(info.multiPv, info);
            } else if (line.startsWith("bestmove ")) {
              clearTimeout(timer);
              this.listeners.delete(fn);
              const result = [...lines.values()].sort(
                (a, b) => a.multiPv - b.multiPv,
              );
              resolve({
                fen,
                bestmove: line.split(" ")[1],
                lines: result,
                depth: result[0]?.depth || 0,
              });
            }
          };
          this.listeners.add(fn);
          this.send(`position fen ${fen}`);
          this.send(
            `go ${options.nodes ? `nodes ${options.nodes}${options.depth ? ` depth ${options.depth}` : ""}` : `depth ${options.depth || 16}`}${options.searchMoves?.length ? ` searchmoves ${options.searchMoves.join(" ")}` : ""}`,
          );
        });
      });
    this.chain = task;
    return task;
  }
  stop() {
    this.send("stop");
  }
  dispose() {
    this.send("quit");
    this.child.stdin.end();
    setTimeout(() => {
      if (this.child.exitCode === null) this.child.kill();
    }, 500).unref();
  }
}
