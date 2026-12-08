import { describe, expect, it } from "vitest";
import { positionTime, REVIEW_BUDGET_MS, REVIEW_DEPTH } from "./review";

describe("review time budget", () => {
  it("searches to depth 21 and fits a game into 10 seconds", () => {
    expect(REVIEW_DEPTH).toBe(21);
    expect(REVIEW_BUDGET_MS).toBe(10_000);
    // An 80-ply game on 6 workers: 14 rounds of searches.
    const t = positionTime(81, 6);
    expect(Math.ceil(81 / 6) * t).toBeLessThanOrEqual(REVIEW_BUDGET_MS * 0.8);
    // Short games get more time per position, but never unbounded.
    expect(positionTime(5, 6)).toBe(3000);
    // Very long games on one core still get a minimal search.
    expect(positionTime(400, 1)).toBe(40);
    expect(positionTime(0, 4)).toBe(0);
  });
});
