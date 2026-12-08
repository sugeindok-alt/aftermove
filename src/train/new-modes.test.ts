import { describe, it, expect, beforeEach } from "vitest";
import { dailyNumber, dailyStreak, pickDaily, shareText } from "../puzzles/daily";
import { loadCareer, recordRound, resetCareer, roundBot, roundColor, seasonTime } from "./career";
import { openingReport } from "./opening-report";
import { engineFile } from "../engine/strength";
import { eloChange } from "../online/protocol";
import { START } from "../game/chess";
import type { SavedGame } from "../game/history";
import type { Puzzle } from "../puzzles/model";

// A tiny localStorage for the node test environment.
const mem = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  },
  window: { dispatchEvent: () => true },
});

describe("daily puzzle", () => {
  const bank = Array.from({ length: 50 }, (_, i) => ({
    id: `p${i}`,
    fen: START,
    line: ["e2e4", "e7e5", "g1f3"],
    rating: 1500,
    themes: [],
    source: "lichess",
  })) as Puzzle[];
  it("is the same for everyone on a day and changes between days", () => {
    const day = new Date(2026, 10, 27, 9);
    expect(pickDaily(bank, day)?.id).toBe(pickDaily(bank, new Date(2026, 10, 27, 23))?.id);
    const week = new Set(Array.from({ length: 7 }, (_, i) => pickDaily(bank, new Date(2026, 10, 20 + i))?.id));
    expect(week.size).toBeGreaterThan(3);
    expect(dailyNumber(new Date(2026, 10, 26, 12))).toBe(1);
    expect(dailyNumber(new Date(2026, 11, 1))).toBe(6);
  });
  it("builds a share grid and counts the streak", () => {
    const text = shareText({ marks: ["ok", "miss", "ok"], solved: true, done: true }, 4, 3);
    expect(text).toBe("Aftermove Daily #4\n■ × ■\nSolved with 1 slip. 3-day streak.");
    const log = {
      "2026-11-26": { marks: [], solved: true, done: true },
      "2026-11-27": { marks: [], solved: true, done: true },
    };
    expect(dailyStreak(log, new Date(2026, 10, 28, 8))).toBe(2);
    expect(dailyStreak(log, new Date(2026, 10, 29, 8))).toBe(0);
  });
});

describe("career", () => {
  beforeEach(() => {
    mem.clear();
    resetCareer();
  });
  it("advances only on wins and crowns a champion", () => {
    expect(roundBot(loadCareer()).id).toBe("pip");
    expect(recordRound(0).advanced).toBe(false);
    expect(recordRound(0.5).text).toMatch(/draw/i);
    for (let i = 0; i < 5; i++) expect(recordRound(1).advanced).toBe(true);
    expect(roundBot(loadCareer()).id).toBe("nova");
    const final = recordRound(1);
    expect(final.champion).toBe(true);
    expect(loadCareer()).toMatchObject({ season: 2, round: 0, championships: 1 });
    expect(seasonTime(2)).toBe("5+3");
    expect([roundColor(0), roundColor(1)]).toEqual(["w", "b"]);
  });
});

describe("opening report", () => {
  const game = (extra: Partial<SavedGame>): SavedGame => ({
    id: Math.random().toString(),
    initialFen: START,
    moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4"],
    headers: {},
    date: "2026-11-20T10:00:00",
    opponent: "Pip",
    result: "0-1",
    reason: "Checkmate",
    humanColor: "w",
    ...extra,
  });
  it("puts the opening you lose most first, with your repeated slip", () => {
    const slip = { ply: 5, san: "d4", bestSan: "Bb5+", color: "w", classification: "Mistake" };
    const review = { moves: [slip], accuracy: { w: 60, b: 80 } } as never;
    const rows = openingReport([
      game({ review }),
      game({ review }),
      game({ moves: ["d4", "d5", "c4", "e6"], result: "1-0" }),
    ]);
    expect(rows[0]).toMatchObject({ family: "Sicilian Defense", side: "w", games: 2, losses: 2, rate: 0 });
    expect(rows[0].slip).toMatchObject({ label: "3.d4", count: 2 });
    expect(rows[0].verdict).toMatch(/keep playing 3\.d4/);
    expect(rows[1].rate).toBe(100);
  });
});

describe("engine and ratings", () => {
  it("picks the right Stockfish build", () => {
    expect(engineFile("lite", true)).toBe("stockfish-19-lite-single.js");
    expect(engineFile("full", false)).toBe("stockfish-19.js");
  });
  it("Elo is symmetric for equal players", () => {
    expect(eloChange(1200, 1200, 1)).toBe(16);
    expect(eloChange(1200, 1600, 1)).toBeGreaterThan(25);
  });
});
