import { Chess } from "chess.js";
import type { Color, Move, PieceSymbol } from "chess.js";
export const START = new Chess().fen();
export const VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};
export type GameData = {
  initialFen: string;
  moves: string[];
  headers: Record<string, string>;
};
export function position(
  initialFen: string,
  moves: string[],
  ply = moves.length,
): Chess {
  const game = new Chess(initialFen);
  for (const move of moves.slice(0, ply)) game.move(move);
  return game;
}
export function importGame(text: string): GameData {
  const game = new Chess();
  if (text.trim().split(/\s+/).length === 6 && text.includes("/"))
    game.load(text.trim());
  else game.loadPgn(text.trim());
  const moves = game.history();
  const headers = game.getHeaders();
  while (game.undo()) {
    /* retain initial FEN */
  }
  return { initialFen: game.fen(), moves, headers };
}
export function exportGame(
  data: GameData,
  comments: Record<number, string> = {},
): string {
  const game = new Chess(data.initialFen);
  for (const [key, value] of Object.entries(data.headers))
    game.setHeader(key, value);
  data.moves.forEach((san, i) => {
    game.move(san);
    if (comments[i + 1]) game.setComment(comments[i + 1]);
  });
  return game.pgn({ maxWidth: 88 });
}
export function gameResult(
  game: Chess,
): { result: string; reason: string } | null {
  if (game.isCheckmate())
    return { result: game.turn() === "w" ? "0-1" : "1-0", reason: "Checkmate" };
  if (game.isStalemate()) return { result: "1/2-1/2", reason: "Stalemate" };
  if (game.isThreefoldRepetition())
    return { result: "1/2-1/2", reason: "Threefold repetition" };
  if (game.isDrawByFiftyMoves())
    return { result: "1/2-1/2", reason: "50-move rule" };
  if (game.isInsufficientMaterial())
    return { result: "1/2-1/2", reason: "Insufficient material" };
  return null;
}
export function material(game: Chess, color: Color) {
  return game
    .board()
    .flat()
    .reduce(
      (sum, p) => sum + (p ? VALUES[p.type] * (p.color === color ? 1 : -1) : 0),
      0,
    );
}
export function timeoutResult(game: Chess, loser: Color) {
  const winner = loser === "w" ? "b" : "w";
  const hasMatingMaterial = game
    .board()
    .flat()
    .some((p) => p?.color === winner && p.type !== "k");
  return !hasMatingMaterial || game.isInsufficientMaterial()
    ? { result: "1/2-1/2", reason: "Time expired · opponent cannot mate" }
    : { result: loser === "w" ? "0-1" : "1-0", reason: "Time expired" };
}
export function uci(move: Move) {
  return move.from + move.to + (move.promotion || "");
}
export function sanLine(fen: string, pv: string[], max = 8): string[] {
  const game = new Chess(fen);
  const result: string[] = [];
  for (const move of pv.slice(0, max)) {
    try {
      const m = game.move(move);
      result.push(m.san);
    } catch {
      break;
    }
  }
  return result;
}
