import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { classificationFacts, classify } from "./classify";
const strong = {
  loss: 0,
  best: true,
  winBefore: 70,
  winAfter: 70,
  secondGap: 20,
};
describe("strict Great classification", () => {
  it("requires best move, a 15-point gap, and a position not already won", () => {
    expect(classify(strong)).toBe("Great");
    expect(classify({ ...strong, secondGap: 14.99 })).toBe("Best");
    expect(classify({ ...strong, best: false })).not.toBe("Great");
    expect(classify({ ...strong, winBefore: 90.1 })).toBe("Best");
    expect(classify({ ...strong, mateInOne: true })).toBe("Best");
  });
  it("labels the actual Fool’s Mate as Best, even with sacrifice evidence", () => {
    const g = new Chess();
    ["f3", "e5", "g4"].forEach((m) => g.move(m));
    const facts = classificationFacts(g.fen(), "d8h4");
    expect(facts.checkmate).toBe(true);
    expect(
      classify({
        ...strong,
        see: { loss: 9, grossGain: 9, immediateGain: 0, offeredPiece: "q" },
        ...facts,
      }),
    ).toBe("Best");
  });
  it("excludes a simple pawn recapture", () => {
    const g = new Chess();
    ["e4", "d5", "exd5"].forEach((m) => g.move(m));
    const facts = classificationFacts(
      g.fen(),
      "d8d5",
      g.history({ verbose: true }).at(-1),
    );
    expect(facts.recapture).toBe(true);
    expect(classify({ ...strong, ...facts })).toBe("Best");
  });
  it("recognizes the only legal escape from check", () => {
    const g = new Chess("7k/8/5K2/8/8/8/8/7R b - - 0 1");
    expect(g.moves()).toEqual(["Kg8"]);
    const facts = classificationFacts(g.fen(), "h8g8");
    expect(facts.onlyCheckEscape).toBe(true);
    expect(classify({ ...strong, ...facts, forced: true })).toBe("Forced");
  });
  it("does not reward routine moves in an already winning position", () => {
    const fen = "6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1";
    expect(
      classify({
        ...strong,
        winBefore: 97,
        winAfter: 97,
        ...classificationFacts(fen, "d1d4"),
      }),
    ).toBe("Best");
  });
});
