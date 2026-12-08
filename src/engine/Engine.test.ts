import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Engine } from "./Engine";
import { START } from "../game/chess";
class FakeWorker {
  static all: FakeWorker[] = [];
  commands: string[] = [];
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  terminated = false;
  constructor(public url: string) {
    FakeWorker.all.push(this);
  }
  postMessage(cmd: string) {
    this.commands.push(cmd);
    if (cmd === "uci")
      queueMicrotask(() => {
        this.emit(
          "option name UCI_Elo type spin default 1320 min 1320 max 3190",
        );
        this.emit("option name UCI_LimitStrength type check default false");
        this.emit("uciok");
      });
    if (cmd === "isready") queueMicrotask(() => this.emit("readyok"));
  }
  emit(data: string) {
    this.onmessage?.({ data });
  }
  terminate() {
    this.terminated = true;
  }
}
const engines: Engine[] = [];
function engine() {
  const e = new Engine();
  engines.push(e);
  return e;
}
beforeEach(() => {
  FakeWorker.all = [];
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal("crossOriginIsolated", true);
  vi.stubGlobal("navigator", { hardwareConcurrency: 4 });
});
afterEach(() => {
  engines.forEach((e) => e.dispose());
  engines.length = 0;
  vi.unstubAllGlobals();
});
it("drains a cancelled search and suppresses stale info before starting the next", async () => {
  const e = engine(),
    info = vi.fn(),
    first = e.analyze(START, { depth: 8, onInfo: info }).catch((err) => err);
  await vi.waitFor(() =>
    expect(FakeWorker.all[0]?.commands).toContain("go depth 8"),
  );
  const worker = FakeWorker.all[0];
  e.stop();
  const next = e.analyze(START, { depth: 10 });
  worker.emit("info depth 8 score cp 50 pv e2e4");
  expect(info).not.toHaveBeenCalled();
  expect(worker.commands).not.toContain("go depth 10");
  worker.emit("bestmove e2e4");
  expect((await first).name).toBe("AbortError");
  await vi.waitFor(() => expect(worker.commands).toContain("go depth 10"));
  worker.emit("info depth 10 score cp 32 pv d2d4 d7d5");
  worker.emit("bestmove d2d4");
  expect((await next).bestmove).toBe("d2d4");
});
it("automatically selects the single-thread build without isolation", async () => {
  vi.stubGlobal("crossOriginIsolated", false);
  const e = engine(),
    job = e.analyze(START, { depth: 4 });
  await vi.waitFor(() =>
    expect(FakeWorker.all[0]?.commands).toContain("go depth 4"),
  );
  const worker = FakeWorker.all[0];
  expect(worker.url).toContain("-lite-single.js");
  expect(
    worker.commands.some((c) =>
      /Skill Level|UCI_Elo|UCI_LimitStrength/.test(c),
    ),
  ).toBe(false);
  worker.emit("info depth 4 score cp 0 pv e2e4");
  worker.emit("bestmove e2e4");
  await job;
});
it("uses fixed node budgets and root moves without UCI strength controls", async () => {
  const e = engine(),
    job = e.analyze(START, {
      nodes: 32000,
      multiPv: 10,
      clearHash: true,
      searchMoves: ["e2e4", "d2d4"],
    });
  await vi.waitFor(() =>
    expect(FakeWorker.all[0]?.commands).toContain(
      "go nodes 32000 searchmoves e2e4 d2d4",
    ),
  );
  const worker = FakeWorker.all[0];
  expect(worker.commands).toContain("setoption name Clear Hash");
  expect(worker.commands).toContain("setoption name MultiPV value 10");
  expect(
    worker.commands.some((c) =>
      /Skill Level|UCI_Elo|UCI_LimitStrength/.test(c),
    ),
  ).toBe(false);
  worker.emit("bestmove e2e4");
  await job;
});
it("restricts fixed-depth alternative searches to the non-sacrificing roots", async () => {
  const e = engine(),
    job = e.analyze(START, { depth: 16, searchMoves: ["d2d4", "g1f3"] });
  await vi.waitFor(() =>
    expect(FakeWorker.all[0]?.commands).toContain(
      "go depth 16 searchmoves d2d4 g1f3",
    ),
  );
  FakeWorker.all[0].emit("info depth 16 score cp 25 pv d2d4 d7d5");
  FakeWorker.all[0].emit("bestmove d2d4");
  expect((await job).bestmove).toBe("d2d4");
});
