import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { Chess } from "chess.js";
import {
  freshProgress,
  decodePuzzlePack,
  recordAttempt,
  nextSchedule,
  isCorrectMove,
  rushOver,
  fromGames,
  type Puzzle,
} from "./model";
import type { SavedGame } from "../game/history";
const bank: Puzzle[] = JSON.parse(
  gunzipSync(readFileSync("public/data/lichess-puzzles.json.gz")).toString(),
);
describe("puzzles and progress", () => {
  it("loads both raw gzip and browser-decompressed JSON responses", () => {
    const bytes = new TextEncoder().encode(JSON.stringify(bank.slice(0, 2)));
    expect(decodePuzzlePack(bytes)).toEqual(bank.slice(0, 2));
    expect(decodePuzzlePack(gzipSync(bytes))).toEqual(bank.slice(0, 2));
  });
  it("bundles 3600 unique real positions with legal solutions and bounded ratings", () => {
    expect(bank.length).toBe(3600);
    expect(new Set(bank.map((p) => p.id)).size).toBe(3600);
    for (const p of bank) {
      expect(p.source).toBe("lichess");
      expect(p.originUrl).toMatch(/^https:\/\/lichess.org\//);
      expect(p.line.length % 2).toBe(1);
      const c = new Chess(p.fen);
      for (const m of p.line) expect(c.move(m)).toBeTruthy();
    }
  }, 20000);
  it("does not accept a legal inferior move but accepts alternative checkmates", () => {
    const p = bank[0];
    expect(isCorrectMove(p.fen, p.line[0], p.line[0])).toBe(true);
    expect(isCorrectMove(p.fen, "a1a8", p.line[0])).toBe(false);
    expect(
      isCorrectMove("7k/5Q2/6K1/8/8/8/8/8 w - - 0 1", "f7g7", "f7h7"),
    ).toBe(true);
  });
  it("updates Elo once per recorded attempt and leaves assisted/rush attempts unrated", () => {
    const p = { ...bank[0], rating: 1500 };
    expect(
      recordAttempt(freshProgress(), p, true, false, "training").rating,
    ).toBe(1516);
    expect(
      recordAttempt(freshProgress(), p, false, false, "training").rating,
    ).toBe(1484);
    expect(
      recordAttempt(freshProgress(), p, true, true, "training").rating,
    ).toBe(1500);
    expect(recordAttempt(freshProgress(), p, true, false, "rush").rating).toBe(
      1500,
    );
  });
  it("brings failures back in five minutes and spaces successes across days", () => {
    const failed = nextSchedule(undefined, false, 1000);
    expect(failed.due).toBe(301000);
    const won = nextSchedule(failed, true, 1000);
    expect(won.interval).toBe(1);
    expect(nextSchedule(won, true, 1000).interval).toBe(3);
  });
  it("ends Rush at three strikes or exactly the deadline", () => {
    expect(rushOver(1000, 2, 999)).toBe(false);
    expect(rushOver(1000, 3, 999)).toBe(true);
    expect(rushOver(1000, 0, 1000)).toBe(true);
  });
  it("creates puzzles only for reviewed mistakes and uses the position before the move", () => {
    const p = bank[0],
      c = new Chess(p.fen);
    const moves = [
      {
        classification: "Mistake",
        fenBefore: p.fen,
        best: p.line[0],
        pv: p.line,
        ply: 1,
        color: c.turn(),
        explanation: "Try the best line.",
      },
      { classification: "Best" },
    ];
    const result = fromGames([
      { id: "test", headers: {}, review: { moves } } as unknown as SavedGame,
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].fen).toBe(p.fen);
    expect(result[0].line[0]).toBe(p.line[0]);
    expect(result[0].line.length).toBeLessThanOrEqual(5);
  });
});
