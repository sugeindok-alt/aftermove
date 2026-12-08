import { expect, it } from "vitest";
import { addVariation, createTree, treePgn } from "./tree";
import { importGame } from "./chess";
it("retains nested variations and annotated main line in exported PGN", () => {
  const data = importGame("1. e4 e5 2. Nf3 Nc6 *");
  let tree = createTree(data);
  const alt = addVariation(tree, "main-1", "c7c5");
  tree = alt.tree;
  const nested = addVariation(tree, alt.id, "g1f3");
  tree = nested.tree;
  expect(tree.nodes[alt.id].children).toContain(nested.id);
  const pgn = treePgn(tree, data, { 2: "Book" });
  expect(pgn).toContain("(1... c5 2. Nf3)");
  expect(pgn).toContain("{Book}");
  expect(importGame(pgn).moves).toEqual(data.moves);
  expect(addVariation(tree, "main-1", "c7c5").id).toBe(alt.id);
});
it("exports a nonstandard black-to-move initial FEN", () => {
  const data = importGame(
    '[SetUp "1"]\n[FEN "7k/8/8/8/8/8/8/KR6 b - - 0 23"]\n\n23... Kg7 24. Rb7+ *',
  );
  const pgn = treePgn(createTree(data), data);
  expect(pgn).toContain("23... Kg7");
  expect(importGame(pgn).initialFen).toBe(data.initialFen);
  expect(importGame(pgn).moves).toEqual(data.moves);
});
