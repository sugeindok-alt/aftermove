import { Chess } from "chess.js";
import type { ReviewedMove, Review } from "./review";
import { gameAccuracy } from "./math";
export const PHASES = ["opening", "middlegame", "endgame"] as const;
export type Phase = (typeof PHASES)[number];
/** Transparent material/ply phase heuristic; sparse phases are reported as absent. */
export function phaseOf(m: Pick<ReviewedMove, "fenBefore" | "ply">): Phase {
  const ps = new Chess(m.fenBefore)
    .board()
    .flat()
    .filter((p) => p !== null);
  const force = ps.reduce(
    (n, p) => n + { p: 0, k: 0, n: 1, b: 1, r: 2, q: 4 }[p.type],
    0,
  );
  if (force <= 6) return "endgame";
  return m.ply <= 20 ? "opening" : "middlegame";
}
export function phaseAccuracy(review: Review, color: "w" | "b") {
  return Object.fromEntries(
    PHASES.map((phase) => {
      const ms = review.moves.filter(
        (m) => m.color === color && phaseOf(m) === phase,
      );
      return [
        phase,
        ms.length ? { accuracy: gameAccuracy(ms), count: ms.length } : null,
      ];
    }),
  ) as Record<Phase, { accuracy: number; count: number } | null>;
}
/** UI estimate only: maps one game's accuracy to a rough rating, not a measured Elo.
   Accuracy rises steeply with strength: beginners still land around 60%, and
   the gap from club player to master is only 80% → 93%. A straight line put
   an 80% game at 2300, so map through rough real-world anchor points instead. */
const RATING_CURVE: [accuracy: number, rating: number][] = [
  [50, 400],
  [62, 600],
  [70, 800],
  [77, 1050],
  [82, 1300],
  [86, 1600],
  [90, 1900],
  [93, 2200],
  [96, 2500],
  [100, 2800],
];
export function estimatedRating(accuracy: number) {
  const a = Math.max(50, Math.min(100, accuracy));
  let i = 1;
  while (i < RATING_CURVE.length - 1 && a > RATING_CURVE[i][0]) i++;
  const [a0, r0] = RATING_CURVE[i - 1],
    [a1, r1] = RATING_CURVE[i];
  return Math.round((r0 + ((a - a0) / (a1 - a0)) * (r1 - r0)) / 50) * 50;
}
/** The turning points worth showing: big swings in winning chances, in game order. */
export function turningPoints(review: Review, limit = 5) {
  const swings = keyMoments(review, 3).filter((m) => Math.abs(m.winAfter - m.winBefore) >= 8);
  // Brilliant moves rarely swing the evaluation (they're the best move), but
  // they're the highlights of a game.
  const brilliant = review.moves.filter((m) => m.classification === "Brilliant").slice(0, 2);
  const picked = new Map([...brilliant, ...swings].map((m) => [m.ply, m]));
  return [...picked.values()].sort((a, b) => a.ply - b.ply).slice(0, limit);
}
export function keyMoments(review: Review, limit = 3) {
  return [...review.moves]
    .sort(
      (a, b) =>
        Math.abs(b.winAfter - b.winBefore) -
          Math.abs(a.winAfter - a.winBefore) || a.ply - b.ply,
    )
    .slice(0, limit);
}
