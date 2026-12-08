import { Chess } from "chess.js";
import type { GameData } from "./chess";
export type Node = {
  id: string;
  parent: string | null;
  children: string[];
  fen: string;
  san: string;
  uci: string;
  ply: number;
  mainPly?: number;
};
export type Tree = { nodes: Record<string, Node>; main: string[] };
/** SAN moves from the start to `id`, through any variation. */
export function pathTo(tree: Tree, id: string): string[] {
  const out: string[] = [];
  for (let n = tree.nodes[id]; n && n.parent; n = tree.nodes[n.parent]) out.unshift(n.san);
  return out;
}
export function createTree(data: GameData): Tree {
  const game = new Chess(data.initialFen);
  const nodes: Record<string, Node> = {
    root: {
      id: "root",
      parent: null,
      children: [],
      fen: game.fen(),
      san: "Start",
      uci: "",
      ply: 0,
      mainPly: 0,
    },
  };
  const main = ["root"];
  let parent = "root";
  data.moves.forEach((san, i) => {
    const m = game.move(san),
      id = `main-${i + 1}`;
    nodes[id] = {
      id,
      parent,
      children: [],
      fen: game.fen(),
      san: m.san,
      uci: m.from + m.to + (m.promotion || ""),
      ply: i + 1,
      mainPly: i + 1,
    };
    nodes[parent].children.push(id);
    parent = id;
    main.push(id);
  });
  return { nodes, main };
}
export function addVariation(
  tree: Tree,
  parentId: string,
  move: string,
): { tree: Tree; id: string } {
  const parent = tree.nodes[parentId],
    game = new Chess(parent.fen),
    m = game.move(move);
  const found = parent.children.find((id) => tree.nodes[id].san === m.san);
  if (found) return { tree, id: found };
  const id = crypto.randomUUID();
  const node: Node = {
    id,
    parent: parentId,
    children: [],
    fen: game.fen(),
    san: m.san,
    uci: m.from + m.to + (m.promotion || ""),
    ply: parent.ply + 1,
  };
  return {
    tree: {
      ...tree,
      nodes: {
        ...tree.nodes,
        [parentId]: { ...parent, children: [...parent.children, id] },
        [id]: node,
      },
    },
    id,
  };
}
export function treePgn(
  tree: Tree,
  data: GameData,
  comments: Record<number, string> = {},
): string {
  const base = new Chess(data.initialFen);
  Object.entries(data.headers).forEach(([k, v]) => base.setHeader(k, v));
  const header = base
    .pgn()
    .split("\n")
    .filter((line) => line.startsWith("["))
    .join("\n");
  function branch(id: string): string {
    const node = tree.nodes[id],
      parent = tree.nodes[node.parent!],
      parts = parent.fen.split(" "),
      prefix = parts[1] === "w" ? `${parts[5]}.` : `${parts[5]}...`;
    const comment =
      node.mainPly && comments[node.mainPly]
        ? ` {${comments[node.mainPly].replace(/[{}]/g, "")}}`
        : "";
    return `${prefix} ${node.san}${comment}${children(id)}`;
  }
  function children(id: string): string {
    const kids = tree.nodes[id].children;
    if (!kids.length) return "";
    const first = kids[0],
      node = tree.nodes[first],
      parent = tree.nodes[id],
      parts = parent.fen.split(" "),
      prefix = parts[1] === "w" ? `${parts[5]}.` : `${parts[5]}...`;
    const comment =
      node.mainPly && comments[node.mainPly]
        ? ` {${comments[node.mainPly].replace(/[{}]/g, "")}}`
        : "";
    return ` ${prefix} ${node.san}${comment}${kids
      .slice(1)
      .map((k) => ` (${branch(k)})`)
      .join("")}${children(first)}`;
  }
  return `${header.startsWith("[") ? header + "\n\n" : ""}${children("root").trim()} ${data.headers.Result || "*"}`;
}
