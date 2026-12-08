import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import { DRILLS, drillState, topicOf } from "./endgames";

describe("endgame drills", () => {
  it("are legal positions: the side not to move is never in check", () => {
    for (const d of DRILLS) {
      const g = new Chess(d.fen);
      expect(g.isGameOver(), d.id).toBe(false);
      const parts = d.fen.split(" ");
      parts[1] = parts[1] === "w" ? "b" : "w";
      parts[3] = "-";
      // Flip the turn: if that side would now be "in check", the original was illegal.
      expect(new Chess(parts.join(" ")).isCheck(), `${d.id}: the other king is in check`).toBe(false);
      expect(d.tip.length, d.id).toBeGreaterThan(20);
    }
    expect(new Set(DRILLS.map((d) => d.id)).size).toBe(DRILLS.length);
    expect(DRILLS.length).toBeGreaterThanOrEqual(25);
  });
  it("covers every topic", () => {
    const topics = new Set(DRILLS.map(topicOf));
    expect(topics.size).toBe(6);
  });
  it("lets trade-friendly drills lose pawns without failing", () => {
    const d = DRILLS.find((x) => x.id === "breakthrough")!;
    const g = new Chess(d.fen);
    g.move("b6"); // the sacrifice
    g.move("cxb6");
    expect(drillState(d, g, 1)).toMatchObject({ status: "playing" });
    const strict = DRILLS.find((x) => x.id === "bishop-pawn")!;
    const s = new Chess("8/8/8/8/8/3k4/8/4KB2 w - - 0 1");
    expect(drillState(strict, s, 3)).toMatchObject({ status: "fail" });
  });
});
