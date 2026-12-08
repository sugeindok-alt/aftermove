/* The coach's game report: how each phase went, what decided the game, and
   which tactical patterns to practise. Pure, so it is easy to test. */
import type { Review, ReviewedMove } from "./review";
import type { Classification } from "./config";
import { PHASES, phaseAccuracy, type Phase } from "./summary";
import { MOTIF_LABELS, type Motif } from "./templates";

export type Grade = "excellent" | "good" | "ok" | "poor";
export type PhaseReport = { phase: Phase; accuracy: number; moves: number; grade: Grade };
export type FocusItem = { motif: Motif; label: string; count: number; plies: number[] };
export type GameReport = {
  side: "w" | "b";
  phases: PhaseReport[];
  headline: string;
  /** Share of moves that were the engine's first choice (or book). */
  topMatch: { found: number; of: number };
  focus: FocusItem[];
  /** The move that cost the most, if any cost a real amount. */
  turning?: ReviewedMove;
  /** The best moment for this side. */
  highlight?: ReviewedMove;
  /** Last ply that was still in the opening book. */
  bookUntil: number;
};

const BAD: Classification[] = ["Inaccuracy", "Mistake", "Miss", "Blunder"];
const SERIOUS: Classification[] = ["Mistake", "Miss", "Blunder"];
const TOP: Classification[] = ["Brilliant", "Great", "Best", "Book"];

export function gradeOf(accuracy: number): Grade {
  return accuracy >= 90 ? "excellent" : accuracy >= 78 ? "good" : accuracy >= 62 ? "ok" : "poor";
}

const moveName = (m: ReviewedMove) => `${Math.ceil(m.ply / 2)}${m.color === "w" ? "." : "…"} ${m.san}`;

/** name: the player when it is not the person reading ("Your" otherwise). */
export function gameReport(review: Review, side: "w" | "b", name?: string): GameReport {
  const own = review.moves.filter((m) => m.color === side);
  const acc = phaseAccuracy(review, side);
  const phases = PHASES.flatMap((phase) => {
    const p = acc[phase];
    return p ? [{ phase, accuracy: p.accuracy, moves: p.count, grade: gradeOf(p.accuracy) }] : [];
  });

  const counts = new Map<Motif, FocusItem>();
  for (const m of own) {
    if (!BAD.includes(m.classification)) continue;
    for (const tag of m.coach?.tags ?? []) {
      if (tag === "defense") continue;
      const item = counts.get(tag) ?? { motif: tag, label: MOTIF_LABELS[tag], count: 0, plies: [] };
      item.count++;
      item.plies.push(m.ply);
      counts.set(tag, item);
    }
  }
  // Serious problems first, then how often they happened.
  const focus = [...counts.values()].sort((a, b) => b.count - a.count || a.plies[0] - b.plies[0]).slice(0, 3);

  const turning = [...own]
    .filter((m) => SERIOUS.includes(m.classification))
    .sort((a, b) => b.winBefore - b.winAfter - (a.winBefore - a.winAfter))[0];
  const rank: Partial<Record<Classification, number>> = { Brilliant: 3, Great: 2, Best: 1 };
  const highlight = [...own]
    .filter((m) => rank[m.classification])
    .sort(
      (a, b) =>
        rank[b.classification]! - rank[a.classification]! ||
        b.winAfter - b.winBefore - (a.winAfter - a.winBefore),
    )[0];
  let bookUntil = 0;
  for (const m of review.moves) {
    if (m.classification !== "Book") break;
    bookUntil = m.ply;
  }
  const found = own.filter((m) => TOP.includes(m.classification)).length;

  return {
    side,
    phases,
    headline: headline(phases, own, turning, highlight, name ? `${name}'s` : "Your"),
    topMatch: { found, of: own.length },
    focus,
    turning,
    highlight,
    bookUntil,
  };
}

function headline(
  phases: PhaseReport[],
  own: ReviewedMove[],
  turning: ReviewedMove | undefined,
  highlight: ReviewedMove | undefined,
  whose: string,
): string {
  if (!own.length) return "No moves to judge yet.";
  const blunders = own.filter((m) => m.classification === "Blunder").length;
  const best = [...phases].sort((a, b) => b.accuracy - a.accuracy)[0];
  const worst = [...phases].sort((a, b) => a.accuracy - b.accuracy)[0];
  const parts: string[] = [];
  if (highlight?.classification === "Brilliant") parts.push(`${moveName(highlight)} was brilliant.`);
  if (!turning) {
    parts.push(
      best && best.grade === "excellent"
        ? `A clean game with no serious mistakes. ${whose} ${best.phase} was especially strong.`
        : "No serious mistakes. Small inaccuracies are what's left to polish.",
    );
  } else {
    const drop = Math.round(turning.winBefore - turning.winAfter);
    parts.push(`The game turned on ${moveName(turning)}, which cost ${drop}% winning chances.`);
    if (best && worst && best.phase !== worst.phase && best.accuracy - worst.accuracy >= 8)
      parts.push(`${whose} ${best.phase} was stronger than the ${worst.phase}.`);
    if (blunders >= 2) parts.push(`${blunders} blunders: slow down and check what your opponent can take.`);
  }
  return parts.join(" ");
}
