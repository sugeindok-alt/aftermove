import { describe, it, expect } from "vitest";
import { mergeActivity, mergeDates, mergeGames, mergePuzzles, mergeRecords } from "./merge";
import { isSyncedKey } from "./keys";

describe("sync merging", () => {
  it("unions games by id, prefers the reviewed copy, and respects deletions", () => {
    const a = JSON.stringify([
      { id: "1", date: "2026-01-01" },
      { id: "2", date: "2026-01-02" },
    ]);
    const b = JSON.stringify([
      { id: "1", date: "2026-01-01", review: { moves: [] } },
      { id: "3", date: "2026-01-03" },
    ]);
    const merged = JSON.parse(mergeGames(a, b, ["2"]));
    expect(merged.map((g: { id: string }) => g.id)).toEqual(["3", "1"]);
    expect(merged[1].review).toBeDefined();
  });
  it("keeps every achievement with its first unlock date", () => {
    expect(JSON.parse(mergeDates('{"a":"2026-02-01"}', '{"a":"2026-01-01","b":"2026-03-01"}'))).toEqual({
      a: "2026-01-01",
      b: "2026-03-01",
    });
  });
  it("unions activity and puzzle attempts", () => {
    const act = JSON.parse(
      mergeActivity('[{"type":"game","at":"1"}]', '[{"type":"game","at":"1"},{"type":"puzzle","at":"2"}]'),
    );
    expect(act).toHaveLength(2);
    const p = JSON.parse(
      mergePuzzles(
        JSON.stringify({ rating: 1500, highScore: 9, schedules: { x: { due: 5 } }, attempts: [{ id: "x", date: "2026-01-01" }] }),
        JSON.stringify({ rating: 1620, highScore: 4, schedules: { x: { due: 9 } }, attempts: [{ id: "y", date: "2026-01-05" }] }),
      ),
    );
    expect(p).toMatchObject({ rating: 1620, highScore: 9, schedules: { x: { due: 9 } } });
    expect(p.attempts).toHaveLength(2);
  });
  it("takes the larger counters in records", () => {
    expect(JSON.parse(mergeRecords('{"dogWins":3,"guess":{"a":50}}', '{"dogWins":1,"guess":{"b":70}}'))).toEqual({
      dogWins: 3,
      guess: { a: 50, b: 70 },
    });
  });
  it("never syncs the account token or the engine cache", () => {
    expect(isSyncedKey("aftermove.games.v1")).toBe(true);
    expect(isSyncedKey("aftermove.online.v1")).toBe(false);
    expect(isSyncedKey("aftermove.engine-cache.v1")).toBe(false);
    expect(isSyncedKey("other.key")).toBe(false);
  });
});
