import book from "./openings.json";
import { START } from "../game/chess";
export function openingAt(initialFen: string, moves: string[]) {
  if (initialFen !== START || !moves.length) return null;
  return (
    book
      .filter((o) => {
        const line = o.moves.split(" ");
        return line.every((m, i) => moves[i] === m);
      })
      .sort((a, b) => b.moves.length - a.moves.length)[0] || null
  );
}
export function isBookMove(initialFen: string, moves: string[]) {
  return (
    initialFen === START &&
    book.some((o) => {
      const line = o.moves.split(" ");
      return (
        moves.length <= line.length && moves.every((m, i) => m === line[i])
      );
    })
  );
}
