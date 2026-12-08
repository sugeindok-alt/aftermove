import { describe, it, expect, vi } from "vitest";
import { reviewGame, type Review } from "./review";
import { importGame, START } from "../game/chess";
import type { Engine } from "../engine/Engine";
import { summaryRoast, SUMMARY_ROASTS } from "./roasts";
import { fromChessCom, fromLichess, chessComResult, validUser } from "../game/online";
import { statsFor } from "../stats/model";
import { freshProgress } from "../puzzles/model";
import type { SavedGame } from "../game/history";
import { reviewSound } from "../game/sound";

describe("live review", () => {
  it("publishes each move as soon as it is labelled, then the full review", async () => {
    const data = importGame("1. f3 e5 2. g4 Qh4# 0-1");
    const best = ["e2e4", "e7e5", "g2g3", "d8h4"];
    let count = 0;
    const fake = {
      analyze: vi.fn(async (fen: string) => {
        const i = count++;
        return {
          fen,
          bestmove: best[i],
          depth: 8,
          lines: [
            {
              depth: 8,
              multiPv: 1,
              score: { cp: [20, -40, -40, -100000][i], ...(i === 3 ? { mate: -1 } : {}) },
              pv: [best[i], "a7a6"],
            },
          ],
        };
      }),
    } as unknown as Engine;
    const partials: Review[] = [];
    const result = await reviewGame(
      data,
      8,
      fake,
      () => {},
      new AbortController().signal,
      (r) => partials.push(r),
    );
    expect(partials.map((p) => p.moves.length)).toEqual([1, 2, 3, 4]);
    expect(partials.every((p) => p.partial)).toBe(true);
    expect(partials[1].positions).toHaveLength(3);
    expect(result.partial).toBeUndefined();
    expect(result.moves).toHaveLength(4);
    // The engine's answer to each move is kept, for the threat arrow.
    expect(result.moves[0].reply?.[0]).toBe("e7e5");
  });
});

describe("game summary roast", () => {
  it("picks a line from the band that matches the accuracy and fills it in", () => {
    const top = summaryRoast(94.25, 3);
    expect(SUMMARY_ROASTS[0].lines.map((l) => l.split("{acc}").join("94.3"))).toContain(top);
    expect(summaryRoast(40, 1)).not.toMatch(/\{acc\}/);
    expect(summaryRoast(40, 1)).toBe(summaryRoast(40, 1));
  });
});

describe("review sounds", () => {
  it("reacts to move quality before falling back to the move type", () => {
    expect(reviewSound("Brilliant", "Rxd7")).toBe("brilliant");
    expect(reviewSound("Blunder", "Qh5")).toBe("blunder");
    expect(reviewSound("Miss", "e4")).toBe("mistake");
    expect(reviewSound("Best", "Qb8+")).toBe("check");
    expect(reviewSound("Best", "O-O-O")).toBe("castle");
    expect(reviewSound("Good", "exd5")).toBe("capture");
  });
});

describe("online import", () => {
  const pgn = '[White "alice"]\n[Black "Bob"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1';
  it("maps chess.com archives, skipping variants, newest results intact", () => {
    const games = fromChessCom(
      [
        {
          url: "https://www.chess.com/game/live/1",
          pgn,
          end_time: 1_700_000_000,
          time_class: "blitz",
          rules: "chess",
          white: { username: "alice", rating: 1200, result: "checkmated" },
          black: { username: "Bob", rating: 1300, result: "win" },
        },
        {
          pgn,
          rules: "chess960",
          white: { username: "alice", result: "win" },
          black: { username: "bob", result: "checkmated" },
        },
      ],
      "bob",
    );
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({ result: "0-1", userColor: "b", speed: "blitz" });
    expect(chessComResult({ white: { username: "a", result: "repetition" }, black: { username: "b", result: "repetition" } })).toBe("1/2-1/2");
  });
  it("maps Lichess NDJSON games, including draws and computer opponents", () => {
    const games = fromLichess(
      [
        {
          id: "abc",
          createdAt: 1_700_000_000_000,
          status: "draw",
          speed: "rapid",
          pgn,
          players: {
            white: { user: { name: "Alice" }, rating: 1500 },
            black: { aiLevel: 3 },
          },
        },
      ],
      "alice",
    );
    expect(games[0]).toMatchObject({
      result: "1/2-1/2",
      userColor: "w",
      black: { name: "Stockfish level 3" },
      url: "https://lichess.org/abc",
    });
  });
  it("only accepts plausible usernames", () => {
    expect(validUser("Magnus_Carlsen")).toBe(true);
    expect(validUser("@hikaru")).toBe(true);
    expect(validUser("a b")).toBe(false);
    expect(validUser("../etc")).toBe(false);
  });
});

describe("rating over time", () => {
  const game = (i: number, acc: number, result = "1-0"): SavedGame => ({
    id: String(i),
    initialFen: START,
    moves: ["e4"],
    headers: {},
    date: `2026-11-${String(i + 1).padStart(2, "0")}T12:00:00`,
    opponent: "Spark",
    result,
    reason: "Checkmate",
    humanColor: "w",
    accuracy: { w: acc, b: 50 },
  });
  it("orders games by date with a rolling average and recent form", () => {
    const games = Array.from({ length: 12 }, (_, i) => game(i, 60 + i * 2, i % 3 ? "1-0" : "0-1")).reverse();
    const s = statsFor(games, freshProgress());
    expect(s.ratings).toHaveLength(12);
    expect(s.ratings[0].accuracy).toBe(60);
    expect(s.ratings.at(-1)!.average).toBeGreaterThan(s.ratings[0].average);
    expect(s.form.recentCount).toBe(10);
    expect(s.form.previous).not.toBeNull();
    expect(s.form.recent!).toBeGreaterThan(s.form.previous!);
  });
});
