import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import { checkBlunder } from "../game/blunder-check";
import { dogRun, dogStatus, raceResult, raceTaunt, RUSH_MS } from "../puzzles/dog-rush";
import { ACHIEVEMENTS, evaluate, type Context } from "./achievements";
import { SKINS } from "./skins";
import { weekStart, weeklyReport } from "./weekly";
import { FAMOUS_GAMES } from "../train/famous-games";
import { guessComment, guessPoints } from "../train/guess";
import { freshProgress } from "../puzzles/model";
import { START } from "../game/chess";
import type { SavedGame } from "../game/history";
import type { ReviewedMove } from "../review/review";

describe("blunder check", () => {
  it("warns about a move that hangs a piece", () => {
    // 1.e4 e5 2.Nf3 Nc6 3.Bc4 d6: Bxf7+?? Kxf7 gives a bishop for a pawn.
    const fen = "r1bqkbnr/ppp2ppp/2np4/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4";
    expect(checkBlunder(fen, { from: "c4", to: "f7" })?.text).toMatch(/bishop on f7/);
    expect(checkBlunder(fen, { from: "b1", to: "c3" })).toBeUndefined();
    const hang = checkBlunder(START, { from: "g1", to: "h3" });
    expect(hang).toBeUndefined();
    // Qh5 in front of a knight that can take it.
    const q = checkBlunder("rnbqkb1r/pppp1ppp/5n2/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 2 3", { from: "d1", to: "h5" });
    expect(q?.text).toMatch(/queen on h5/);
  });
  it("warns about allowing mate in one", () => {
    // Fool's mate setup: 1.f3 e5 — 2.g4?? allows Qh4#.
    const fen = "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2";
    expect(checkBlunder(fen, { from: "g2", to: "g4" })?.text).toMatch(/Qh4#/);
    expect(checkBlunder(fen, { from: "e2", to: "e4" })).toBeUndefined();
  });
  it("does not blame you for a piece that was already hanging", () => {
    // Black's knight on e4 already hangs to nothing; white plays a quiet move.
    const fen = "rnbqkb1r/pppp1ppp/8/4p3/4n3/2N5/PPPP1PPP/R1BQKBNR w KQkq - 0 4";
    expect(checkBlunder(fen, { from: "a2", to: "a3" })).toBeUndefined();
  });
});

describe("dog race", () => {
  it("is deterministic, bounded by time and three strikes", () => {
    const run = dogRun(42);
    expect(dogRun(42)).toEqual(run);
    expect(run.every((e) => e.at < RUSH_MS)).toBe(true);
    expect(run.filter((e) => !e.ok).length).toBeLessThanOrEqual(3);
    const end = dogStatus(run, RUSH_MS);
    expect(end.done).toBe(true);
    expect(end.score).toBeGreaterThan(5);
    expect(dogStatus(run, 0)).toMatchObject({ score: 0, strikes: 0, done: false });
  });
  it("taunts the leader and reports the result", () => {
    expect(raceTaunt(1, 3, 0).mood).toBe("proud");
    expect(raceTaunt(4, 2, 0).mood).toBe("meh");
    expect(raceResult(10, 8).won).toBe(true);
    expect(raceResult(8, 8).won).toBe(false);
  });
});

const move = (extra: Partial<ReviewedMove>): ReviewedMove =>
  ({ ply: 5, san: "Nxf7", color: "w", classification: "Brilliant", loss: 0, winBefore: 50, winAfter: 70, uci: "e5f7", ...extra }) as ReviewedMove;
const game = (extra: Partial<SavedGame>): SavedGame => ({
  id: "g",
  initialFen: START,
  moves: ["e4", "e5", "Nf3"],
  headers: { White: "You", Black: "Nova" },
  date: "2026-11-18T12:00:00",
  opponent: "Nova · 2300",
  result: "1-0",
  reason: "Checkmate",
  humanColor: "w",
  botId: "nova",
  accuracy: { w: 92, b: 70 },
  ...extra,
});
const ctx = (extra: Partial<Context> = {}): Context => ({
  games: [],
  puzzles: freshProgress(),
  bestStreak: 0,
  drills: {},
  openings: {},
  records: { dogRaces: 0, dogWins: 0, guess: {} },
  ...extra,
});

describe("achievements", () => {
  it("starts locked and unlocks from real data", () => {
    expect(evaluate(ctx(), {}).every((a) => !a.unlocked)).toBe(true);
    const review = { moves: [move({}), move({ color: "b", classification: "Blunder" })] } as never;
    // 90% only counts in a real game (20+ moves each), not a 3-move one.
    const long = Array.from({ length: 40 }, () => "Nf3");
    expect(
      evaluate(ctx({ games: [game({ review })] }), {}).find((a) => a.id === "accuracy-90")!.unlocked,
    ).toBe(false);
    const states = evaluate(
      ctx({ games: [game({ review, moves: long })], bestStreak: 4, drills: { lucena: { solved: 1, best: 9 } } }),
      {},
    );
    const on = new Set(states.filter((a) => a.unlocked).map((a) => a.id));
    for (const id of ["first-game", "first-win", "first-brilliant", "accuracy-90", "beat-nova", "streak-3", "lucena"])
      expect(on.has(id), id).toBe(true);
    expect(on.has("streak-10")).toBe(false);
    expect(states.find((a) => a.id === "beat-all-bots")!.value).toBe(1);
  });
  it("every skin is unlocked by a real achievement", () => {
    const ids = new Set(ACHIEVEMENTS.map((a) => a.id));
    for (const s of SKINS) if (s.unlock) expect(ids.has(s.unlock), s.id).toBe(true);
  });
});

describe("weekly report", () => {
  it("starts weeks on Monday", () => {
    expect(weekStart(new Date("2026-11-25T15:00:00")).getDay()).toBe(1);
    expect(weekStart(new Date("2026-11-23T00:30:00")).getDate()).toBe(23);
  });
  it("finds the best moment, worst blunder and what to practise", () => {
    const worst = move({ ply: 9, san: "Qh5", classification: "Blunder", loss: 40, coach: { tags: ["hanging"] } as never });
    const review = { moves: [move({}), worst], accuracy: { w: 80, b: 70 } } as never;
    const r = weeklyReport(
      [game({ review, date: "2026-11-24T12:00:00" }), game({ id: "old", date: "2026-11-17T12:00:00", accuracy: { w: 70, b: 70 } })],
      freshProgress(),
      [{ type: "drill", at: "2026-11-25T10:00:00" }],
      weekStart(new Date("2026-11-25T12:00:00")),
    );
    expect(r.games).toBe(1);
    expect(r.wins).toBe(1);
    expect(r.best?.move.san).toBe("Nxf7");
    expect(r.worst?.move.san).toBe("Qh5");
    expect(r.practise?.tag).toBe("hanging");
    expect(r.drills).toBe(1);
    expect(r.verdict).toMatch(/up/);
  });
});

describe("guess the move", () => {
  it.each(FAMOUS_GAMES.map((g) => [g.title, g]))("%s is a legal game score", (_t, g) => {
    const c = new Chess();
    for (const san of g.moves.split(" ")) expect(c.move(san).san).toBe(san);
  });
  it("scores exact matches highest and falls off with the loss", () => {
    expect(guessPoints(true, 0)).toBe(10);
    expect([1, 4, 8, 15, 50].map((l) => guessPoints(false, l))).toEqual([8, 6, 4, 2, 0]);
    expect(guessComment(10, "Nf3", 1).mood).toBe("proud");
  });
});
