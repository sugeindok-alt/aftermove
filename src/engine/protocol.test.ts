import { expect, it } from "vitest";
import { normalizeScore, parseInfo, formatScore } from "./protocol";
it("normalizes scores once to White", () => {
  expect(normalizeScore(140, undefined, "b").cp).toBe(-140);
  expect(normalizeScore(0, -3, "b")).toEqual({ cp: 100000, mate: 3 });
  expect(formatScore(normalizeScore(0, 3, "b"))).toBe("−M3");
});
it("parses full PVs and rejects bounds/incomplete info", () => {
  expect(
    parseInfo(
      "info depth 16 multipv 2 score cp -25 nodes 45 pv e7e5 g1f3",
      "b",
    ),
  ).toEqual({ depth: 16, multiPv: 2, score: { cp: 25 }, pv: ["e7e5", "g1f3"] });
  expect(
    parseInfo("info depth 10 score cp 40 lowerbound pv e2e4", "w"),
  ).toBeNull();
  expect(parseInfo("info string hello", "w")).toBeNull();
});
