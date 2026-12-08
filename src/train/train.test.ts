import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import { DRILLS, drillState } from "./endgames";
import { FAMILIES, bookMoves, findFamily, lineName, pickBookReply } from "./openings";
import { dailySummary, goalsFor } from "./daily";
import {
  LIVE_LINES,
  commentOnMove,
  commentOnReply,
  liveLabel,
} from "../game/live-coach";

describe("endgame drills", () => {
  it.each(DRILLS.map((d) => [d.name, d]))("%s starts from a legal, live position", (_n, d) => {
    const game = new Chess(d.fen);
    expect(game.isGameOver()).toBe(false);
    expect(game.moves().length).toBeGreaterThan(0);
    expect(drillState(d, game, 0)).toEqual({ status: "playing", left: d.moves });
  });
  const queen = DRILLS.find((d) => d.id === "kq-k")!;
  it("rewards checkmate and punishes stalemate", () => {
    const mate = new Chess("k7/1Q6/1K6/8/8/8/8/8 b - - 0 1");
    expect(drillState(queen, mate, 5).status).toBe("success");
    const stale = new Chess("k7/2Q5/1K6/8/8/8/8/8 b - - 0 1");
    expect(drillState(queen, stale, 5)).toMatchObject({ status: "fail", reason: expect.stringMatching(/stalemate/i) });
  });
  it("fails when the queen is lost or time runs out", () => {
    expect(drillState(queen, new Chess("8/8/8/4k3/8/8/8/4K3 w - - 0 1"), 3).status).toBe("fail");
    expect(drillState(queen, new Chess(queen.fen), queen.moves).status).toBe("fail");
  });
  it("counts promotion for pawn drills and survival for the Philidor", () => {
    const kp = DRILLS.find((d) => d.id === "kp-k")!;
    const promoted = new Chess("8/4P3/8/8/8/2k5/8/4K3 w - - 0 1");
    promoted.move("e8=Q");
    expect(drillState(kp, promoted, 6).status).toBe("success");
    const philidor = DRILLS.find((d) => d.id === "philidor")!;
    expect(drillState(philidor, new Chess(philidor.fen), philidor.moves).status).toBe("success");
  });
});

describe("opening trainer", () => {
  it("groups the book into families with legal lines", () => {
    expect(FAMILIES.length).toBeGreaterThan(20);
    const sicilian = findFamily("Sicilian Defense")!;
    expect(sicilian.side).toBe("b");
    expect(sicilian.lines.length).toBeGreaterThan(5);
    expect(findFamily("Italian Game")?.side).toBe("w");
  });
  it("offers only book continuations and names the deepest line", () => {
    const sicilian = findFamily("Sicilian Defense")!;
    const next = bookMoves(sicilian, ["e4"]);
    expect([...next.keys()]).toEqual(["c5"]);
    expect(pickBookReply(sicilian, ["e4"], () => 0.5)).toBe("c5");
    expect(pickBookReply(sicilian, ["e4", "e5"])).toBeUndefined();
    expect(lineName(sicilian, ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6"])).toBe("Sicilian Defense: Najdorf");
  });
});

describe("daily goals and streak", () => {
  const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, "0")}:00:00`).toISOString();
  const day = (d: string, ...types: ("game" | "review" | "puzzle" | "drill")[]) =>
    types.map((type) => ({ type, at: at(d) }));
  it("needs the target count per goal", () => {
    const g = goalsFor([...day("2026-11-25", "puzzle", "puzzle")], "2026-11-25");
    expect(g.find((x) => x.type === "puzzle")).toMatchObject({ count: 2, done: false });
  });
  it("counts consecutive days with two goals met, keeping today open", () => {
    const entries = [
      ...day("2026-11-22", "game", "review"),
      ...day("2026-11-23", "game", "drill"),
      ...day("2026-11-24", "game", "puzzle", "puzzle", "puzzle"),
      ...day("2026-11-25", "game"),
    ];
    const s = dailySummary(entries, new Date("2026-11-25T18:00:00"));
    expect(s.streak).toBe(3);
    expect(s.todayMet).toBe(false);
    expect(s.done).toBe(1);
    const after = dailySummary([...entries, ...day("2026-11-25", "drill")], new Date("2026-11-25T18:00:00"));
    expect(after.streak).toBe(4);
    expect(after.best).toBe(4);
    expect(after.week.filter((d) => d.met)).toHaveLength(4);
  });
  it("breaks the streak after a missed day", () => {
    const s = dailySummary(
      [...day("2026-11-20", "game", "review"), ...day("2026-11-22", "game", "review")],
      new Date("2026-11-25T09:00:00"),
    );
    expect(s.streak).toBe(0);
    expect(s.best).toBe(1);
  });
});

describe("live coach", () => {
  it("grades moves on the review scale", () => {
    expect(liveLabel(0, true, true)).toBe("Best");
    expect(liveLabel(4, false, false)).toBe("Good");
    expect(liveLabel(8, false, false)).toBe("Inaccuracy");
    expect(liveLabel(15, false, false)).toBe("Mistake");
    expect(liveLabel(40, false, false)).toBe("Blunder");
  });
  it("fills every placeholder and reacts to what happened", () => {
    for (let ply = 1; ply < 30; ply++)
      for (const loss of [0, 4, 8, 15, 40]) {
        const c = commentOnMove({ san: "Nxe5", ply, loss, isBest: false, isGood: false, captured: "p" });
        expect(c.text).not.toMatch(/[{}]/);
      }
    expect(commentOnMove({ san: "Qh7#", ply: 9, loss: 0, isBest: true, isGood: true }).mood).toBe("proud");
    expect(commentOnReply({ san: "Bxf3", ply: 4, captured: "n" })?.text).not.toMatch(/[{}]/);
    expect(commentOnReply({ san: "e5", ply: 2 })).toBeUndefined();
    expect(Object.values(LIVE_LINES).flat().length).toBeGreaterThan(60);
  });
});
