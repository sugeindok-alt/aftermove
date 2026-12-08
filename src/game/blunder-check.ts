/* Training mode: warn before a move that obviously throws the game away.
   Fast static checks only (no engine), so the warning is instant. */
import { Chess, type Square } from "chess.js";

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME: Record<string, string> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};
export type BlunderWarning = { text: string; squares: string[] };

/** Cheapest attacker of `square` for the side to move, or undefined. */
function cheapestAttacker(game: Chess, square: Square) {
  return game
    .moves({ verbose: true })
    .filter((m) => m.to === square && m.captured)
    .sort((a, b) => VALUE[a.piece] - VALUE[b.piece])[0];
}

/** Material the opponent wins by force on one square (simple exchange). */
function exchangeLoss(game: Chess, square: Square): number {
  const attacker = cheapestAttacker(game, square);
  if (!attacker) return 0;
  const victim = VALUE[attacker.captured!];
  game.move(attacker);
  const back = exchangeLoss(game, square);
  game.undo();
  // The capturer may stop the exchange whenever continuing is worse.
  return Math.max(0, victim - back);
}

/** What the opponent could already win on each square before our move,
    found by passing the turn (a "null move"). */
function hangingBefore(fen: string) {
  const out = new Map<string, number>();
  const parts = fen.split(" ");
  parts[1] = parts[1] === "w" ? "b" : "w";
  parts[3] = "-";
  let game: Chess;
  try {
    game = new Chess(parts.join(" "));
  } catch {
    return out; // e.g. we are in check: no null move possible
  }
  for (const row of game.board())
    for (const p of row)
      if (p && p.color !== game.turn() && p.type !== "k")
        out.set(p.square, exchangeLoss(game, p.square));
  return out;
}

export function checkBlunder(fen: string, move: { from: string; to: string; promotion?: string }): BlunderWarning | undefined {
  const game = new Chess(fen);
  let played;
  try {
    played = game.move(move);
  } catch {
    return;
  }
  if (game.isCheckmate()) return;
  // 1. Does the reply mate immediately?
  for (const reply of game.moves({ verbose: true })) {
    game.move(reply);
    const mate = game.isCheckmate();
    game.undo();
    if (mate)
      return {
        text: `Careful! After that, ${reply.san} is checkmate.`,
        squares: [reply.from, reply.to],
      };
  }
  // 2. Does it leave a piece hanging that wasn't hanging before?
  const me = played.color;
  const taken = played.captured ? VALUE[played.captured] : 0;
  const already = hangingBefore(fen);
  let worst: { loss: number; square: string; piece: string } | undefined;
  for (const row of game.board())
    for (const p of row) {
      if (!p || p.color !== me || p.type === "k") continue;
      const loss = exchangeLoss(game, p.square);
      const net =
        p.square === played.to
          ? loss - taken
          : loss - (already.get(p.square) ?? 0);
      if (net >= 2 && (!worst || net > worst.loss))
        worst = { loss: net, square: p.square, piece: p.type };
    }
  if (worst)
    return {
      text: `Hold on: that hangs your ${NAME[worst.piece]} on ${worst.square}. Play it anyway?`,
      squares: [worst.square],
    };
}
