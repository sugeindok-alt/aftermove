import type { SavedGame } from "../game/history";
import type { Progress as PuzzleProgress } from "../puzzles/model";
import { BOTS } from "../game/bots";
import { openingAt } from "../review/openings";
import {
  phaseAccuracy,
  PHASES,
  estimatedRating,
  type Phase,
} from "../review/summary";
import { MOTIF_LABELS, type Motif } from "../review/templates";
export function humanSide(game: SavedGame): "w" | "b" | undefined {
  if (game.humanColor) return game.humanColor;
  if (game.reason === "Imported review") return;
  if (game.headers.White === "You") return "w";
  if (game.headers.Black === "You") return "b";
}
export function gameScore(result: string, side: "w" | "b"): number | undefined {
  if (result === "1/2-1/2") return 0.5;
  if (result !== "1-0" && result !== "0-1") return;
  return (result === "1-0") === (side === "w") ? 1 : 0;
}
export function localDay(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function dayStreak(dates: string[], now = new Date()): number {
  const days = new Set(dates.map((d) => localDay(d))),
    cursor = new Date(now);
  if (!days.has(localDay(cursor))) cursor.setDate(cursor.getDate() - 1);
  let count = 0;
  while (days.has(localDay(cursor))) {
    count++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}
type ResultRow = { win: number; draw: number; loss: number; total: number };
const resultRow = (): ResultRow => ({ win: 0, draw: 0, loss: 0, total: 0 });
function addResult(row: ResultRow, score: number) {
  row.total++;
  if (score === 1) row.win++;
  else if (score === 0.5) row.draw++;
  else row.loss++;
}
export type AccuracyPoint = {
  day: string;
  you: number | null;
  white: number | null;
  black: number | null;
  games: number;
};
export type RatingPoint = {
  date: string;
  accuracy: number;
  rating: number;
  /** Rolling estimate over the last five games. */
  average: number;
  opponent: string;
  score: number;
};
const mean = (nums: number[]) =>
  nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
export function statsFor(
  games: SavedGame[],
  puzzles: PuzzleProgress,
  scope: "you" | "all" = "you",
  now = new Date(),
) {
  const personal = games.filter(
    (g) => humanSide(g) && gameScore(g.result, humanSide(g)!) !== undefined,
  );
  const selected = scope === "you" ? personal : games;
  const reviewed = selected.filter((g) => g.accuracy || g.review);
  const days = new Map<string, SavedGame[]>();
  reviewed.forEach((g) => {
    const d = localDay(g.date);
    days.set(d, [...(days.get(d) || []), g]);
  });
  const timeline: AccuracyPoint[] = [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, gs]) => ({
      day,
      games: gs.length,
      you: mean(
        gs.flatMap((g) => {
          const s = humanSide(g),
            a = g.accuracy || g.review?.accuracy;
          return s && a ? [a[s]] : [];
        }),
      ),
      white: mean(gs.map((g) => (g.accuracy || g.review!.accuracy).w)),
      black: mean(gs.map((g) => (g.accuracy || g.review!.accuracy).b)),
    }));
  const colors = { w: resultRow(), b: resultRow() };
  const bots = new Map<string, ResultRow & { id: string; name: string }>();
  const openings = new Map<
    string,
    {
      name: string;
      eco: string;
      total: number;
      score: number;
      accuracies: number[];
    }
  >();
  personal.forEach((g) => {
    const side = humanSide(g)!,
      score = gameScore(g.result, side)!;
    addResult(colors[side], score);
    const id = g.botId || g.opponent;
    const b = bots.get(id) || {
      id,
      name: BOTS.find((bot) => bot.id === id)?.name || g.opponent,
      ...resultRow(),
    };
    addResult(b, score);
    bots.set(id, b);
    const opening = g.review?.opening || openingAt(g.initialFen, g.moves),
      name = opening?.name || "Unclassified opening";
    const row = openings.get(name) || {
      name,
      eco: opening?.eco || "—",
      total: 0,
      score: 0,
      accuracies: [],
    };
    row.total++;
    row.score += score;
    const accuracy = (g.accuracy || g.review?.accuracy)?.[side];
    if (accuracy !== undefined) row.accuracies.push(accuracy);
    openings.set(name, row);
  });
  const mistakes = new Map<string, number>(),
    phases = Object.fromEntries(
      PHASES.map((p) => [p, { sum: 0, count: 0 }]),
    ) as Record<Phase, { sum: number; count: number }>;
  selected.forEach((g) => {
    if (!g.review) return;
    const side = scope === "you" ? humanSide(g) : undefined;
    g.review.moves
      .filter(
        (m) =>
          (!side || m.color === side) &&
          ["Mistake", "Blunder", "Miss"].includes(m.classification),
      )
      .forEach((m) => {
        for (const tag of new Set(
          m.coach?.tags.length ? m.coach.tags : ["calculation"],
        ))
          mistakes.set(tag, (mistakes.get(tag) || 0) + 1);
      });
    for (const color of side ? [side] : (["w", "b"] as const)) {
      const values = phaseAccuracy(g.review, color);
      for (const phase of PHASES) {
        const value = values[phase];
        if (value) {
          phases[phase].sum += value.accuracy * value.count;
          phases[phase].count += value.count;
        }
      }
    }
  });
  const openingRows = [...openings.values()]
    .map((o) => ({
      ...o,
      rate: (o.score / o.total) * 100,
      accuracy: mean(o.accuracies),
    }))
    .sort(
      (a, b) =>
        b.rate - a.rate ||
        (b.accuracy ?? -1) - (a.accuracy ?? -1) ||
        b.total - a.total,
    );
  const solved = puzzles.attempts.filter((a) => a.correct || a.solvedAt);
  // Estimated rating per reviewed personal game, with a 5-game rolling average.
  const ownGames = personal
    .filter((g) => (g.accuracy || g.review?.accuracy) !== undefined)
    .sort((a, b) => a.date.localeCompare(b.date));
  const ratings: RatingPoint[] = [];
  ownGames.forEach((g, i) => {
    const accuracy = (g.accuracy || g.review!.accuracy)[humanSide(g)!];
    const window = ownGames
      .slice(Math.max(0, i - 4), i + 1)
      .map((x) => (x.accuracy || x.review!.accuracy)[humanSide(x)!]);
    ratings.push({
      date: g.date,
      accuracy,
      rating: estimatedRating(accuracy),
      average: estimatedRating(mean(window)!),
      opponent: g.opponent,
      score: gameScore(g.result, humanSide(g)!)!,
    });
  });
  const lastTen = ratings.slice(-10).map((r) => r.accuracy),
    previousTen = ratings.slice(-20, -10).map((r) => r.accuracy);
  return {
    ratings,
    form: {
      recent: mean(lastTen),
      previous: mean(previousTen),
      recentCount: lastTen.length,
      wins: ratings.slice(-10).filter((r) => r.score === 1).length,
    },
    personalCount: personal.length,
    reviewedCount: reviewed.length,
    timeline,
    average: mean(
      reviewed.flatMap((g) => {
        const a = g.accuracy || g.review!.accuracy;
        return scope === "you" ? [a[humanSide(g)!]] : [a.w, a.b];
      }),
    ),
    colors,
    bots: [...bots.values()].sort((a, b) => b.total - a.total),
    openings: openingRows,
    mistakes: [...mistakes]
      .map(([tag, count]) => ({
        tag,
        label: MOTIF_LABELS[tag as Motif] || "Calculation",
        count,
      }))
      .sort((a, b) => b.count - a.count),
    phases: PHASES.map((phase) => ({
      phase,
      accuracy: phases[phase].count
        ? phases[phase].sum / phases[phase].count
        : null,
      count: phases[phase].count,
    })),
    solved: solved.length,
    playedStreak: dayStreak(
      games
        .filter((g) => g.reason !== "Imported review" && g.moves.length)
        .map((g) => g.date),
      now,
    ),
    puzzleStreak: dayStreak(
      solved.map((a) => a.solvedAt || a.date),
      now,
    ),
  };
}
