import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import { detectMoveMotifs, explainMove } from "./coach";
import { estimatedRating, phaseOf, keyMoments } from "./summary";
import type { ReviewedMove, Review } from "./review";
import { START } from "../game/chess";
function reviewed(
  fen: string,
  uci: string,
  best: string,
  extra: Partial<ReviewedMove> = {},
): ReviewedMove {
  const g = new Chess(fen),
    side = g.turn(),
    m = g.move(uci);
  return {
    ply: 1,
    san: m.san,
    uci,
    color: side,
    fenBefore: fen,
    fenAfter: g.fen(),
    classification: "Mistake",
    loss: 12,
    accuracy: 60,
    winBefore: 60,
    winAfter: 48,
    best,
    bestSan: new Chess(fen).move(best).san,
    pv: [best],
    before: { cp: 100 },
    after: { cp: -30 },
    explanation: "",
    ...extra,
  };
}
describe("position-backed coach motifs", () => {
  it("does not call a queen trade with a pawn behind it a skewer", () => {
    const g = new Chess();
    g.loadPgn("1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4");
    const motifs = detectMoveMotifs(g.fen(), "d8f6");
    expect(motifs.some((m) => m.type === "skewer")).toBe(false);
    expect(motifs.some((m) => m.type === "defense")).toBe(true);
  });
  it.each([
    ["fork", "6k1/7r/8/3N4/8/8/8/K7 w - - 0 1", "d5f6"],
    ["pin", "8/8/8/8/3k4/2n5/8/2B3K1 w - - 0 1", "c1b2"],
    ["skewer", "8/8/8/8/3r4/2k5/8/2B3K1 w - - 0 1", "c1b2"],
    ["discovered", "3k4/8/8/8/8/8/3B4/3R2K1 w - - 0 1", "d2e3"],
    ["backRank", "6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1", "e1e8"],
    ["trade", "3q2k1/8/8/3r4/8/8/8/RQ1R2K1 w - - 0 1", "d1d5"],
    ["kingSafety", "4k3/8/8/8/8/8/6P1/6K1 w - - 0 1", "g2g4"],
    ["promotion", "7k/8/P7/8/8/8/8/6K1 w - - 0 1", "a6a7"],
  ])("detects %s from legal geometry", (type, fen, move) =>
    expect(detectMoveMotifs(fen, move).map((m) => m.type)).toContain(type),
  );
  it("names the actual undefended piece and square", () => {
    const result = explainMove(
      reviewed("k7/8/8/6p1/8/5N2/8/6K1 w - - 0 1", "f3h4", "f3e5"),
    );
    expect(result.tags).toContain("hanging");
    expect(result.text).toContain("knight on h4");
  });
  it("explains the capture behind the better move", () => {
    const result = explainMove(
      reviewed("6k1/8/8/3r4/8/8/8/3Q2K1 w - - 0 1", "g1h1", "d1d5"),
    );
    expect(result.tags).toContain("capture");
    expect(result.idea).toContain("rook on d5");
  });
  it("reports missed and allowed mates from signed engine data and legal lines", () => {
    const g = new Chess();
    ["f3", "e5", "g4"].forEach((m) => g.move(m));
    const missed = explainMove(
      reviewed(g.fen(), "b8c6", "d8h4", {
        before: { cp: -100000, mate: -1 },
        after: { cp: 0 },
        pv: ["d8h4"],
      }),
    );
    expect(missed.tags).toContain("missedMate");
    expect(missed.text).toContain("Qh4#");
    g.undo();
    const allowed = explainMove(
      reviewed(g.fen(), "g2g4", "g2g3", {
        before: { cp: 0 },
        after: { cp: -100000, mate: -1 },
      }),
      ["d8h4"],
    );
    expect(allowed.tags).toContain("allowedMate");
    expect(allowed.text).toContain("mate in 1");
  });
  it("does not invent a fork for an ordinary opening move", () =>
    expect(detectMoveMotifs(START, "g1f3").map((m) => m.type)).not.toContain(
      "fork",
    ));
});
it("reports phases and a clearly bounded rating proxy", () => {
  expect(phaseOf({ fenBefore: START, ply: 1 })).toBe("opening");
  expect(phaseOf({ fenBefore: START, ply: 25 })).toBe("middlegame");
  expect(
    phaseOf({ fenBefore: "6k1/8/8/8/8/8/P7/6K1 w - - 0 1", ply: 50 }),
  ).toBe("endgame");
  expect(estimatedRating(0)).toBe(400);
  expect(estimatedRating(100)).toBe(2800);
  // An 80% game is club level, not master level.
  expect(estimatedRating(79.8)).toBe(1200);
  expect(estimatedRating(76.2)).toBe(1000);
  expect(estimatedRating(93)).toBe(2200);
  const ms = [3, 20, 5, 12].map((loss, i) => ({
    ply: i + 1,
    winBefore: 50,
    winAfter: 50 - loss,
  }));
  expect(keyMoments({ moves: ms } as Review).map((m) => m.ply)).toEqual([
    2, 4, 3,
  ]);
});
