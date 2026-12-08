import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import { findThreats } from "./bots";
import { START } from "./chess";
import { botParameters } from "./bot-config";
import {
  moveProbabilities,
  plausibleMove,
  pickHumanMove,
  cosmeticThinkTime,
} from "./human-bot";
import type { Analysis, AnalyzeOptions } from "../engine/Engine";
import type { EngineLine } from "../engine/protocol";
const line = (move: string, cp: number, mate?: number): EngineLine => ({
  pv: [move],
  depth: 10,
  multiPv: 1,
  score: { cp, mate },
});
describe("human-like fixed-node bots", () => {
  it("does not turn saturated winning positions into random choices", () => {
    const candidates = moveProbabilities(
      START,
      [line("e2e4", 4000), line("d2d4", 2000)],
      botParameters(1200),
      "solid",
      0,
    );
    expect(candidates[0].probability).toBeGreaterThan(0.9999);
  });
  it("breaks 100-percent mating ties by the shortest mate", () => {
    const candidates = moveProbabilities(
      START,
      [line("e2e4", 100000, 1), line("d2d4", 100000, 4), line("g1f3", 5000)],
      botParameters(800),
      "solid",
      0,
    );
    expect(candidates).toEqual([{ move: "e2e4", probability: 1 }]);
  });
  it("scales effort and mistakes with rating and interpolates intermediate levels", () => {
    expect(botParameters(400).nodes).toBe(200);
    expect(botParameters(2400).nodes).toBe(400000);
    // Halfway on a log scale between 200 and 2,500 nodes.
    expect(botParameters(600).nodes).toBe(707);
    expect(botParameters(800).blunderChance).toBe(0.16);
    expect(botParameters(1200).targetCpl).toBe(75);
    // Weaker levels look at (and sometimes play) more candidate moves.
    expect(botParameters(400).multiPv).toBeGreaterThan(botParameters(1600).multiPv);
    // Each step up in rating blunders less.
    const chances = [600, 1000, 1300, 1600, 1900, 2300].map(
      (r) => botParameters(r).blunderChance,
    );
    expect([...chances].sort((a, b) => b - a)).toEqual(chances);
  });
  it("gives weaker moves substantially more probability at low ratings", () => {
    const lines = [line("e2e4", 30), line("d2d4", -40), line("b1a3", -180)];
    const low = moveProbabilities(START, lines, botParameters(400), "solid", 0),
      high = moveProbabilities(START, lines, botParameters(2400), "solid", 0);
    expect(low[2].probability).toBeGreaterThan(high[2].probability * 20);
    expect(low.reduce((s, p) => s + p.probability, 0)).toBeCloseTo(1);
  });
  it("correctly applies Black’s win percentages", () => {
    const fen = START.replace(" w ", " b "),
      p = moveProbabilities(
        fen,
        [line("e7e5", -100), line("d7d5", 100)],
        botParameters(1600),
        "solid",
        0,
      );
    expect(p[0].probability).toBeGreaterThan(p[1].probability);
  });
  it("excludes early king wandering above 400 without excluding legal check escapes", () => {
    const board = new Chess();
    board.move("e4");
    board.move("e5");
    const walk = board.moves({ verbose: true }).find((m) => m.lan === "e1e2")!;
    expect(walk).toBeTruthy();
    expect(plausibleMove(board, walk, 800)).toBe(false);
    expect(plausibleMove(board, walk, 400)).toBe(true);
  });
  it("only chooses an intentional mistake when shallow/deeper evidence disagrees", async () => {
    const calls: AnalyzeOptions[] = [];
    const answers = [
      [line("e2e4", 30), line("d2d4", 20)],
      [line("e2e4", 40), line("g1f3", 30), line("d2d4", 25)],
      [line("e2e4", 30), line("g1f3", -300), line("d2d4", 20)],
    ];
    const engine = {
      analyze: async (fen: string, opts: AnalyzeOptions = {}) => {
        calls.push(opts);
        const lines = answers.shift()!;
        return { fen, lines, bestmove: lines[0].pv[0], depth: 10 } as Analysis;
      },
    };
    const result = await pickHumanMove(engine, START, 400, "solid", {
      random: () => 0,
    });
    expect(result.mode).toBe("mistake");
    expect(result.move).toBe("g1f3");
    expect(result.shallowLoss).toBe(10);
    expect(result.verifiedLoss).toBe(330);
    expect(calls.every((c) => c.nodes && !c.movetime)).toBe(true);
    expect(calls[2].searchMoves).toContain("g1f3");
  });
  it("allows normal king activity in pawn-heavy rook endings", () => {
    const board = new Chess(
      "r3k2r/ppp2ppp/8/3pp3/3PP3/8/PPP2PPP/R3K2R w KQkq - 0 1",
    );
    const activeKing = board
      .moves({ verbose: true })
      .find((m) => m.lan === "e1e2")!;
    expect(plausibleMove(board, activeKing, 2000)).toBe(true);
  });
  it("does not continue a cancelled decision after its first search", async () => {
    const ctrl = new AbortController();
    let calls = 0;
    const engine = {
      analyze: async (fen: string) => {
        calls++;
        ctrl.abort();
        return { fen, lines: [line("e2e4", 20)], bestmove: "e2e4", depth: 4 };
      },
    };
    await expect(
      pickHumanMove(engine, START, 400, "solid", {
        signal: ctrl.signal,
        random: () => 0,
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(calls).toBe(1);
  });
  it("keeps cosmetic delays bounded and low-rated bots faster", () => {
    const lines = [line("e2e4", 20), line("d2d4", 18)],
      board = new Chess();
    const low = cosmeticThinkTime(
        board,
        "e2e4",
        lines,
        botParameters(400),
        undefined,
        () => 0.5,
      ),
      high = cosmeticThinkTime(
        board,
        "e2e4",
        lines,
        botParameters(2400),
        undefined,
        () => 0.5,
      );
    expect(low).toBeGreaterThanOrEqual(300);
    expect(high).toBeLessThanOrEqual(3000);
    expect(low).toBeLessThan(high);
  });
});
describe("concrete threat arrows", () => {
  it("finds a hanging knight and does not invent opening threats", () => {
    expect(findThreats(START)).toHaveLength(0);
    expect(findThreats("k7/8/8/6p1/7N/8/8/6K1 w - - 0 1")).toContainEqual(
      expect.objectContaining({ from: "g5", to: "h4" }),
    );
  });
  it("shows actual checking lines when the king is in check", () => {
    expect(findThreats("4k3/8/8/8/8/8/8/4R1K1 b - - 0 1")).toContainEqual(
      expect.objectContaining({ from: "e1", to: "e8", reason: "Check" }),
    );
  });
});
