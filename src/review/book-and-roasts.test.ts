import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import book from "./openings.json";
import { isBookMove, openingAt } from "./openings";
import { START } from "../game/chess";
import { ROASTS, roastFor, pieceName } from "./roasts";
import { CLASSES, type Classification } from "./config";

describe("opening book", () => {
  it.each(book.map((o) => [o.name, o.moves]))(
    "%s is legal and written in exact SAN",
    (_name, moves) => {
      const board = new Chess();
      for (const san of moves.split(" ")) {
        const played = board.move(san);
        expect(played.san).toBe(san);
      }
    },
  );
  it("recognizes book prefixes and names the deepest line", () => {
    expect(isBookMove(START, ["e4", "c5", "Nf3", "d6"])).toBe(true);
    expect(isBookMove(START, ["e4", "c5", "Nf3", "d6", "Qd2"])).toBe(false);
    expect(openingAt(START, ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6"])?.name).toBe(
      "Sicilian Defense: Najdorf",
    );
  });
});

describe("dog coach roasts", () => {
  it("has several lines for every classification", () => {
    for (const c of Object.keys(CLASSES) as Classification[])
      expect(ROASTS[c].length).toBeGreaterThanOrEqual(4);
  });
  it("fills every placeholder and is stable per move", () => {
    for (const c of Object.keys(CLASSES) as Classification[])
      for (let ply = 1; ply < 40; ply++) {
        const line = roastFor(c, "Qxf7+", ply);
        expect(line).not.toMatch(/\{|\}/);
        expect(roastFor(c, "Qxf7+", ply)).toBe(line);
      }
  });
  it("names the moving piece", () => {
    expect(pieceName("Nf3")).toBe("knight");
    expect(pieceName("exd5")).toBe("pawn");
    expect(pieceName("O-O-O")).toBe("king");
  });
});
