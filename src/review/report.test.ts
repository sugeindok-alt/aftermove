import { describe, expect, it } from "vitest";
import type { Review, ReviewedMove } from "./review";
import type { Classification } from "./config";
import type { Motif } from "./templates";
import { gameReport, gradeOf } from "./report";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
function move(ply: number, classification: Classification, win: [number, number], tags: Motif[] = []): ReviewedMove {
  return {
    ply,
    san: `m${ply}`,
    uci: "e2e4",
    color: ply % 2 ? "w" : "b",
    fenBefore: START,
    fenAfter: START,
    classification,
    loss: 0,
    accuracy: classification === "Blunder" ? 20 : 95,
    winBefore: win[0],
    winAfter: win[1],
    best: "e2e4",
    bestSan: "e4",
    pv: [],
    before: { cp: 0 },
    after: { cp: 0 },
    explanation: "",
    coach: tags.length ? { text: "", tags, evidence: [] } : undefined,
  };
}
const review = (moves: ReviewedMove[]): Review => ({
  moves,
  positions: [],
  accuracy: { w: 80, b: 80 },
  depth: 16,
  opening: null as unknown as Review["opening"],
});

describe("coach report", () => {
  it("grades accuracy", () => {
    expect(gradeOf(95)).toBe("excellent");
    expect(gradeOf(80)).toBe("good");
    expect(gradeOf(65)).toBe("ok");
    expect(gradeOf(40)).toBe("poor");
  });

  it("finds the turning point, the book length and what to practise", () => {
    const r = gameReport(
      review([
        move(1, "Book", [50, 50]),
        move(2, "Book", [50, 50]),
        move(3, "Best", [50, 52]),
        move(4, "Best", [48, 48]),
        move(5, "Blunder", [52, 12], ["hanging"]),
        move(6, "Best", [88, 88]),
        move(7, "Mistake", [12, 5], ["hanging", "fork"]),
        move(8, "Best", [95, 95]),
        move(9, "Inaccuracy", [5, 3], ["defense"]),
      ]),
      "w",
    );
    expect(r.bookUntil).toBe(2);
    expect(r.turning?.ply).toBe(5);
    expect(r.headline).toContain("3. m5");
    expect(r.focus.map((f) => [f.motif, f.count])).toEqual([
      ["hanging", 2],
      ["fork", 1],
    ]);
    expect(r.focus[0].plies).toEqual([5, 7]);
    expect(r.topMatch).toEqual({ found: 2, of: 5 });
    expect(r.phases.map((p) => p.phase)).toEqual(["opening"]);
  });

  it("praises a clean game", () => {
    const r = gameReport(review([move(1, "Best", [50, 52]), move(3, "Great", [52, 60])]), "w");
    expect(r.turning).toBeUndefined();
    expect(r.headline).toMatch(/no serious mistakes/i);
    expect(r.highlight?.ply).toBe(3);
  });
});
