import { Chess, type Move, type PieceSymbol, type Square } from "chess.js";
import { VALUES } from "../game/chess";

const gain = (move: Move) =>
  (move.captured ? VALUES[move.captured] : 0) +
  (move.promotion ? VALUES[move.promotion] - VALUES.p : 0);

/** Legal, minimax static exchanges on one square. Legal move generation handles
 * pins, x-rays, king safety, en passant and promotion. Either player may stop
 * exchanging unless every legal check evasion captures on this square. */
function continuation(
  board: Chess,
  square: Square,
  memo: Map<string, number>,
): number {
  const key = board.fen() + ":" + square;
  const cached = memo.get(key);
  if (cached !== undefined) return cached;
  const legal = board.moves({ verbose: true });
  const captures = legal.filter(
    (move) => move.to === square && !!move.captured,
  );
  let best =
    board.isCheck() && captures.length > 0 && captures.length === legal.length
      ? -Infinity
      : 0;
  for (const move of captures) {
    board.move(move);
    const value = gain(move) - continuation(board, square, memo);
    board.undo();
    best = Math.max(best, value);
  }
  memo.set(key, best);
  return best;
}

/** Net material won by the side making this capture, with optimal recaptures. */
export function staticExchange(fen: string, move: string): number {
  const board = new Chess(fen),
    played = board.move(move);
  return gain(played) - continuation(board, played.to, new Map());
}

export type SacrificeSee = {
  loss: number;
  grossGain: number;
  immediateGain: number;
  offeredPiece?: PieceSymbol;
  capture?: string;
};

/** Measure the newly offered material against the position BEFORE the move.
 * In Nxb5 cxb5 Bxb5, the initial pawn and the recaptured pawn both count:
 * a knight for two pawns loses one point, not two. */
export function sacrificeSee(fen: string, move: string): SacrificeSee {
  const board = new Chess(fen),
    played = board.move(move),
    immediateGain = gain(played);
  const after = board.fen(),
    memo = new Map<string, number>();
  let result: SacrificeSee = { loss: 0, grossGain: 0, immediateGain };
  for (const capture of board
    .moves({ verbose: true })
    .filter((m) => m.captured)) {
    board.move(capture);
    const grossGain = gain(capture) - continuation(board, capture.to, memo);
    board.undo();
    const loss = grossGain - immediateGain;
    if (loss <= result.loss) continue;
    // An unrelated piece that was already hanging does not turn an ordinary
    // move into a fresh sacrifice. Compare its prior exchange liability.
    if (capture.to !== played.to) {
      const fields = fen.split(" ");
      fields[1] = board.turn();
      fields[3] = "-";
      const prior = new Chess(fields.join(" "));
      const previousLoss = Math.max(
        0,
        ...prior
          .moves({ verbose: true })
          .filter((m) => m.to === capture.to && m.captured)
          .map((m) => staticExchange(prior.fen(), m.lan)),
      );
      if (previousLoss >= grossGain) continue;
    }
    result = {
      loss,
      grossGain,
      immediateGain,
      offeredPiece: capture.captured,
      capture: capture.lan,
    };
  }
  // This assertion also guards accidental failure to undo a recursive branch.
  if (board.fen() !== after)
    throw new Error("Exchange evaluation changed the position");
  return result;
}
