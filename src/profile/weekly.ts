/* Weekly report: Monday–Sunday summary of your games and training. */
import type { SavedGame } from "../game/history";
import type { Progress as PuzzleProgress } from "../puzzles/model";
import type { ReviewedMove } from "../review/review";
import { humanSide, gameScore, localDay } from "../stats/model";
import { MOTIF_LABELS, type Motif } from "../review/templates";

type Entry = { type: string; at: string };
export type Moment = { game: SavedGame; move: ReviewedMove };
export type WeeklyReport = {
  start: string;
  end: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  accuracy: number | null;
  previousAccuracy: number | null;
  best?: Moment;
  worst?: Moment;
  practise?: { tag: string; label: string; count: number };
  puzzles: number;
  drills: number;
  verdict: string;
};

/** Monday 00:00 of the week containing `d` (local time). */
export function weekStart(d: Date) {
  const s = new Date(d);
  s.setHours(0, 0, 0, 0);
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
  return s;
}
const within = (iso: string, a: Date, b: Date) => {
  const t = new Date(iso).getTime();
  return t >= a.getTime() && t < b.getTime();
};
const mean = (xs: number[]) =>
  xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null;

function accuracyIn(games: SavedGame[], a: Date, b: Date) {
  return mean(
    games
      .filter((g) => within(g.date, a, b))
      .flatMap((g) => {
        const s = humanSide(g),
          acc = g.accuracy || g.review?.accuracy;
        return s && acc ? [acc[s]] : [];
      }),
  );
}

export function weeklyReport(
  games: SavedGame[],
  puzzles: PuzzleProgress,
  activity: Entry[],
  start: Date,
): WeeklyReport {
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const before = new Date(start);
  before.setDate(before.getDate() - 7);
  const mine = games.filter((g) => humanSide(g) && within(g.date, start, end));
  let wins = 0,
    draws = 0,
    losses = 0;
  for (const g of mine) {
    const s = gameScore(g.result, humanSide(g)!);
    if (s === 1) wins++;
    else if (s === 0.5) draws++;
    else if (s === 0) losses++;
  }
  const moves = mine.flatMap((g) =>
    (g.review?.moves || [])
      .filter((m) => m.color === humanSide(g))
      .map((move) => ({ game: g, move })),
  );
  const rank = { Brilliant: 3, Great: 2, Best: 1 } as Record<string, number>;
  const best = moves
    .filter((m) => rank[m.move.classification])
    .sort(
      (a, b) =>
        rank[b.move.classification] - rank[a.move.classification] ||
        b.move.winAfter - b.move.winBefore - (a.move.winAfter - a.move.winBefore),
    )[0];
  const worst = moves
    .filter((m) => ["Blunder", "Mistake", "Miss"].includes(m.move.classification))
    .sort((a, b) => b.move.loss - a.move.loss)[0];
  const tags = new Map<string, number>();
  for (const { move } of moves)
    if (["Blunder", "Mistake", "Miss"].includes(move.classification))
      for (const t of new Set(move.coach?.tags.length ? move.coach.tags : ["calculation"]))
        tags.set(t, (tags.get(t) || 0) + 1);
  const top = [...tags].sort((a, b) => b[1] - a[1])[0];
  const accuracy = accuracyIn(games, start, end),
    previousAccuracy = accuracyIn(games, before, start);
  const puzzleCount = puzzles.attempts.filter(
    (a) => (a.correct || a.solvedAt) && within(a.solvedAt || a.date, start, end),
  ).length;
  const drills = activity.filter((e) => e.type === "drill" && within(e.at, start, end)).length;
  const verdict = !mine.length && !puzzleCount && !drills
    ? "No games this week yet."
    : accuracy !== null && previousAccuracy !== null
      ? accuracy >= previousAccuracy + 2
        ? `Accuracy up ${(accuracy - previousAccuracy).toFixed(1)} points. Who replaced you?`
        : accuracy <= previousAccuracy - 2
          ? `Accuracy down ${(previousAccuracy - accuracy).toFixed(1)} points. We need to talk.`
          : "Steady week. Not better, not worse. Very stable. Like a rock. A rock that blunders."
      : wins > losses
        ? "More wins than losses. I'll allow it."
        : "Busy week. Let's see if any of it stuck.";
  return {
    start: localDay(start),
    end: localDay(new Date(end.getTime() - 1)),
    games: mine.length,
    wins,
    draws,
    losses,
    accuracy,
    previousAccuracy,
    best,
    worst,
    practise: top && {
      tag: top[0],
      label: MOTIF_LABELS[top[0] as Motif] || "Calculation",
      count: top[1],
    },
    puzzles: puzzleCount,
    drills,
    verdict,
  };
}
