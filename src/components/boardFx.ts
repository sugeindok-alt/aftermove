/* Short celebrations drawn on the board: checkmate, promotion, and a
   brilliant/great move in review. Rendered inside the board frame as an
   overlay, never as a transform on the board itself. */
import type { Chess } from "chess.js";

export type BoardFx = { kind: "mate" | "promotion" | "brilliant" | "great"; square: string; id: string };

/** The effect for the move that was just played, if any. */
export function fxForMove(
  after: Chess,
  last: { to: string; promotion?: string } | undefined,
  id: string,
): BoardFx | undefined {
  if (!last) return;
  if (after.isCheckmate()) {
    const king = after
      .board()
      .flat()
      .find((p) => p?.type === "k" && p.color === after.turn());
    if (king) return { kind: "mate", square: king.square, id: id + ":mate" };
  }
  if (last.promotion) return { kind: "promotion", square: last.to, id: id + ":promo" };
}
