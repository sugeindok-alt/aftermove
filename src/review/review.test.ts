import { describe, it, expect } from "vitest";
import { winPercent, winningChance, moveAccuracy, gameAccuracy } from "./math";
import { classify } from "./classify";
import { isBookMove, openingAt } from "./openings";
import { START } from "../game/chess";
describe("win probability and accuracy", () => {
  it("is symmetric and handles mate from either player", () => {
    expect(winPercent(0)).toBe(50);
    expect(winPercent(100) + winPercent(-100)).toBeCloseTo(100);
    expect(winningChance({ cp: -100000, mate: 0 }, "b")).toBe(100);
    expect(winningChance({ cp: 100000, mate: 3 }, "b")).toBe(0);
  });
  it("uses the specified exponential formula and bounds", () => {
    expect(moveAccuracy(60, 60)).toBeCloseTo(100, 3);
    expect(moveAccuracy(60, 70)).toBeCloseTo(100, 3);
    expect(moveAccuracy(100, 0)).toBe(0);
    expect(moveAccuracy(60, 50)).toBeCloseTo(63.58, 1);
  });
  it("combines weighted and harmonic means without NaNs", () => {
    expect(gameAccuracy([])).toBe(0);
    expect(gameAccuracy([{ accuracy: 100, winBefore: 50, winAfter: 50 }])).toBe(
      100,
    );
    expect(gameAccuracy([{ accuracy: 0, winBefore: 100, winAfter: 0 }])).toBe(
      0,
    );
  });
});
describe("classification thresholds and precedence", () => {
  const base = { winBefore: 60, winAfter: 60 };
  it.each([
    [0, "Excellent"],
    [2, "Good"],
    [5, "Inaccuracy"],
    [10, "Mistake"],
    [20, "Mistake"],
    [20.01, "Blunder"],
  ] as const)("classifies loss %s as %s", (loss, label) =>
    expect(classify({ ...base, loss })).toBe(label),
  );
  it("identifies book, forced, best, great, brilliant and misses", () => {
    expect(classify({ ...base, loss: 0, book: true, best: true })).toBe("Book");
    expect(classify({ ...base, loss: 0, forced: true })).toBe("Forced");
    expect(classify({ ...base, loss: 0, best: true })).toBe("Best");
    expect(classify({ ...base, loss: 0, best: true, secondGap: 15 })).toBe(
      "Great",
    );
    expect(
      classify({
        ...base,
        loss: 1,
        see: { loss: 3, grossGain: 3, immediateGain: 0, offeredPiece: "n" },
        alternativeWin: 50,
        alternativesVerified: true,
      }),
    ).toBe("Brilliant");
    expect(classify({ ...base, loss: 7, previous: "Mistake" })).toBe("Miss");
    expect(
      classify({
        ...base,
        winBefore: 95,
        loss: 0,
        see: { loss: 3, grossGain: 3, immediateGain: 0, offeredPiece: "n" },
        alternativeWin: 95,
        alternativesVerified: true,
      }),
    ).toBe("Excellent");
  });
  it("looks up the small opening book", () => {
    expect(isBookMove(START, ["e4", "e5", "Nf3", "Nc6", "Bb5"])).toBe(true);
    expect(openingAt(START, ["e4", "e5", "Nf3", "Nc6", "Bb5"])?.eco).toBe(
      "C60",
    );
    expect(isBookMove(START, ["a4", "h5"])).toBe(false);
  });
});
