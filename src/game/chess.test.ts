import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import {
  START,
  importGame,
  exportGame,
  gameResult,
  position,
  timeoutResult,
} from "./chess";
describe("chess rules and PGN", () => {
  it("round-trips headers, moves and comments", () => {
    const data = importGame(
      '[White "Ada"]\n[Black "Ben"]\n\n1. e4 e5 2. Nf3 Nc6 *',
    );
    const pgn = exportGame(data, { 1: "Excellent. [%eval 0.3]" });
    expect(importGame(pgn).moves).toEqual(data.moves);
    expect(pgn).toContain("Excellent");
    expect(importGame(pgn).headers.White).toBe("Ada");
  });
  it("imports FEN and rejects illegal PGN", () => {
    expect(importGame(START).moves).toEqual([]);
    expect(() => importGame("1. e5")).toThrow();
  });
  it("recognizes checkmate", () => {
    expect(
      gameResult(position(START, ["f3", "e5", "g4", "Qh4#"]))?.result,
    ).toBe("0-1");
  });
  it("recognizes repetitions and insufficient material", () => {
    expect(
      gameResult(
        position(START, [
          "Nf3",
          "Nf6",
          "Ng1",
          "Ng8",
          "Nf3",
          "Nf6",
          "Ng1",
          "Ng8",
        ]),
      )?.reason,
    ).toBe("Threefold repetition");
    expect(gameResult(new Chess("8/8/8/8/8/4k3/8/4K3 w - - 0 1"))?.reason).toBe(
      "Insufficient material",
    );
  });
  it("recognizes stalemate and the 50-move rule", () => {
    expect(
      gameResult(new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"))?.reason,
    ).toBe("Stalemate");
    expect(
      gameResult(new Chess("7k/8/8/8/8/8/8/KR6 w - - 100 51"))?.reason,
    ).toBe("50-move rule");
  });
  it("draws on time when the opponent has only a king", () => {
    expect(
      timeoutResult(new Chess("7k/8/8/8/8/8/8/KR6 w - - 0 1"), "w").result,
    ).toBe("1/2-1/2");
    expect(timeoutResult(new Chess(START), "w").result).toBe("0-1");
  });
});
