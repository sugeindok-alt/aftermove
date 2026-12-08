import { describe, it, expect } from "vitest";
import { dayStreak, gameScore, humanSide, statsFor } from "./model";
import { freshProgress, markSolved, recordAttempt } from "../puzzles/model";
import type { Puzzle } from "../puzzles/model";
import { START } from "../game/chess";
import type { SavedGame } from "../game/history";
import type { Review, ReviewedMove } from "../review/review";
const game = (extra: Partial<SavedGame> = {}): SavedGame => ({
  id: "one",
  initialFen: START,
  moves: ["e4", "e5"],
  headers: { White: "You", Black: "Spark" },
  date: "2026-11-18T12:00:00",
  opponent: "Spark",
  result: "1-0",
  reason: "Checkmate",
  humanColor: "w",
  botId: "spark",
  accuracy: { w: 80, b: 60 },
  ...extra,
});
const move = (color: "w" | "b", tag: string): ReviewedMove =>
  ({
    color,
    classification: "Mistake",
    ply: 1,
    fenBefore: START,
    accuracy: 80,
    winBefore: 50,
    winAfter: 40,
    coach: { tags: [tag] },
  }) as ReviewedMove;
describe("local statistics", () => {
  it("reports absent data honestly", () => {
    const s = statsFor([], freshProgress());
    expect(s.average).toBeNull();
    expect(s.timeline).toEqual([]);
    expect(s.phases.every((p) => p.accuracy === null)).toBe(true);
    expect(s.playedStreak).toBe(0);
  });
  it("calculates results from the player’s color", () => {
    expect(gameScore("0-1", "b")).toBe(1);
    expect(gameScore("1/2-1/2", "b")).toBe(0.5);
    expect(gameScore("*", "w")).toBeUndefined();
    const s = statsFor(
      [game(), game({ id: "two", humanColor: "b", result: "1-0" })],
      freshProgress(),
    );
    expect(s.colors.w.win).toBe(1);
    expect(s.colors.b.loss).toBe(1);
    expect(s.bots[0].win).toBe(1);
    expect(s.bots[0].total).toBe(2);
  });
  it("excludes imports from personal outcomes even when a player is named You", () => {
    const imported = game({ humanColor: undefined, reason: "Imported review" });
    expect(humanSide(imported)).toBeUndefined();
    expect(statsFor([imported], freshProgress()).personalCount).toBe(0);
    expect(statsFor([imported], freshProgress(), "all").reviewedCount).toBe(1);
  });
  it("averages daily accuracy for the correct side and counts draws as half an opening point", () => {
    const s = statsFor(
      [game(), game({ id: "two", humanColor: "b", result: "1/2-1/2" })],
      freshProgress(),
    );
    expect(s.timeline[0].you).toBe(70);
    expect(s.openings[0].rate).toBe(75);
    expect(s.openings[0].accuracy).toBe(70);
  });
  it("filters mistake motifs to the player side while allowing all-review exploration", () => {
    const g = game({
      review: { moves: [move("w", "fork"), move("b", "pin")] } as Review,
    });
    expect(statsFor([g], freshProgress()).mistakes.map((m) => m.tag)).toEqual([
      "fork",
    ]);
    expect(
      statsFor([g], freshProgress(), "all").mistakes.map((m) => m.tag),
    ).toEqual(["fork", "pin"]);
  });
  it("counts consecutive local calendar days, allowing yesterday but not an older gap", () => {
    expect(
      dayStreak(
        ["2026-11-17T13:00:00", "2026-11-18T13:00:00"],
        new Date("2026-11-19T13:00:00"),
      ),
    ).toBe(2);
    expect(
      dayStreak(["2026-11-17T13:00:00"], new Date("2026-11-19T13:00:00")),
    ).toBe(0);
    expect(
      dayStreak(
        ["2026-10-24T13:00:00", "2026-10-25T13:00:00", "2026-10-26T13:00:00"],
        new Date("2026-10-26T13:00:00"),
      ),
    ).toBe(3);
  });
  it("records a retry solve without awarding back the lost rating or changing its retry schedule", () => {
    const p = { id: "p", rating: 1500, themes: ["fork"] } as Puzzle;
    const failed = recordAttempt(
        freshProgress(),
        p,
        false,
        false,
        "training",
        1000,
      ),
      solved = markSolved(failed, "p", 2000);
    expect(solved.rating).toBe(1484);
    expect(solved.schedules.p).toEqual(failed.schedules.p);
    expect(statsFor([], solved).solved).toBe(1);
    expect(solved.attempts[0].correct).toBe(false);
  });
});
