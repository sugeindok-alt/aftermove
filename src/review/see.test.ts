import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import { staticExchange, sacrificeSee } from "./see";
import { classify, classificationFacts, brilliantRules } from "./classify";
import { importGame, position } from "../game/chess";
const opera = importGame(
  "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0",
);
describe("legal static exchange evaluation", () => {
  it("rejects even piece exchanges and offers that cannot be taken profitably", () => {
    expect(sacrificeSee("rk6/8/8/8/8/8/8/R5K1 w - - 0 1", "a1a8").loss).toBe(0);
    expect(
      sacrificeSee("3qk3/8/8/8/2B1P3/8/8/4K3 w - - 0 1", "c4d5").loss,
    ).toBe(0);
  });
  it("distinguishes a free pawn from a defended pawn", () => {
    expect(staticExchange("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1", "e4d5")).toBe(1);
    expect(staticExchange("4k3/8/2p5/3p4/4P3/8/8/4K3 w - - 0 1", "e4d5")).toBe(
      0,
    );
  });
  it("excludes pinned recapturers and reveals x-ray defenders", () => {
    expect(
      staticExchange("4k3/4p3/3p4/2B5/8/8/8/4R1K1 w - - 0 1", "c5d6"),
    ).toBe(1);
    expect(staticExchange("3rk3/8/8/3p4/8/8/3R4/3RK3 w - - 0 1", "d2d5")).toBe(
      1,
    );
  });
  it("accounts for promotion and en-passant material", () => {
    expect(staticExchange("7k/P7/8/8/8/8/8/7K w - - 0 1", "a7a8q")).toBe(8);
    expect(staticExchange("7k/8/8/3pP3/8/8/8/7K w - d6 0 1", "e5d6")).toBe(1);
  });
  it("counts both compensating pawns in Opera 10.Nxb5", () => {
    const board = position(opera.initialFen, opera.moves, 18);
    const see = sacrificeSee(board.fen(), "c3b5");
    expect(see.loss).toBe(1);
    expect(
      classify({
        ...classificationFacts(board.fen(), "c3b5"),
        see,
        loss: 0,
        best: true,
        winBefore: 70,
        winAfter: 70,
        alternativeWin: 60,
        alternativesVerified: true,
      }),
    ).not.toBe("Brilliant");
  });
  it("recognizes the full queen offer in Opera 16.Qb8+", () => {
    const board = position(opera.initialFen, opera.moves, 30);
    const see = sacrificeSee(board.fen(), "b3b8");
    expect(see.loss).toBe(9);
    expect(
      classify({
        ...classificationFacts(board.fen(), "b3b8"),
        see,
        loss: 0,
        best: true,
        winBefore: 100,
        winAfter: 100,
        forcesMate: true,
        alternativeWin: 97,
        alternativeMate: false,
        alternativesVerified: true,
      }),
    ).toBe("Brilliant");
  });
});
describe("every Brilliant exclusion", () => {
  const good = {
    loss: 0,
    best: true,
    winBefore: 70,
    winAfter: 70,
    see: {
      loss: 3,
      grossGain: 3,
      immediateGain: 0,
      offeredPiece: "n" as const,
    },
    alternativeWin: 60,
    alternativesVerified: true,
  };
  it.each([
    { recapture: true },
    { forced: true },
    { mateInOne: true },
    { capturesHigher: true },
    { fewCheckReplies: true },
    { winAfter: 44.9 },
    { alternativeWin: 95 },
    { alternativesVerified: false },
    {
      see: {
        loss: 1,
        grossGain: 1,
        immediateGain: 0,
        offeredPiece: "p" as const,
      },
    },
    { loss: 2.01, best: false },
    { forcesMate: true, alternativeMate: true, alternativeWin: 100 },
  ])("does not award Brilliant when a mandatory rule fails: %j", (override) => {
    expect(classify({ ...good, ...override })).not.toBe("Brilliant");
    expect(
      brilliantRules({ ...good, ...override }).some((rule) => !rule.passed),
    ).toBe(true);
  });
  it("recognizes two legal check replies", () => {
    const board = new Chess("7k/8/8/5K2/8/8/8/7R b - - 0 1");
    expect(board.moves()).toHaveLength(2);
    expect(classificationFacts(board.fen(), "h8g8").fewCheckReplies).toBe(true);
  });
});
