/* Run Aftermove's Stockfish 19 review over a player's recent games and add up
   their move labels (Brilliant, Great, Blunder...), accuracy per phase and the
   tactical patterns they miss. The labels are Aftermove's own, so they can
   differ a little from chess.com's. */
import { importGame } from "../game/chess";
import { reviewGame, REVIEW_BUDGET_MS, REVIEW_DEPTH, type Review, type ReviewEngine } from "../review/review";
import { gameReport } from "../review/report";
import { CLASSES, type Classification } from "../review/config";
import type { Phase } from "../review/summary";
import type { Insight, ScoutGame } from "./scout";

export type EngineScan = {
  games: number;
  moves: number;
  counts: Record<Classification, number>;
  accuracy: number;
  phases: Partial<Record<Phase, number>>;
  motifs: { label: string; count: number }[];
  /** Games with a Brilliant move by the player, for "show me". */
  brilliantGames: { id: string; ply: number }[];
  insights: Insight[];
};

export function emptyCounts() {
  return Object.fromEntries(Object.keys(CLASSES).map((k) => [k, 0])) as Record<Classification, number>;
}

/** Adds one reviewed game (the player's moves only) into the running totals. */
export function addReview(
  total: { counts: Record<Classification, number>; accuracies: number[]; phases: Record<string, number[]>; motifs: Map<string, number>; brilliant: { id: string; ply: number }[]; moves: number },
  review: Review,
  game: Pick<ScoutGame, "id" | "color">,
) {
  const own = review.moves.filter((m) => m.color === game.color);
  for (const m of own) total.counts[m.classification]++;
  total.moves += own.length;
  total.accuracies.push(review.accuracy[game.color]);
  const report = gameReport(review, game.color);
  for (const p of report.phases) (total.phases[p.phase] ??= []).push(p.accuracy);
  for (const f of report.focus) total.motifs.set(f.label, (total.motifs.get(f.label) ?? 0) + f.count);
  const first = own.find((m) => m.classification === "Brilliant");
  if (first) total.brilliant.push({ id: game.id, ply: first.ply });
}

export function newTotals() {
  return {
    counts: emptyCounts(),
    accuracies: [] as number[],
    phases: {} as Record<string, number[]>,
    motifs: new Map<string, number>(),
    brilliant: [] as { id: string; ply: number }[],
    moves: 0,
  };
}

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : 0);

export function summarize(t: ReturnType<typeof newTotals>): EngineScan {
  const phases = Object.fromEntries(Object.entries(t.phases).map(([k, v]) => [k, avg(v)])) as EngineScan["phases"];
  const motifs = [...t.motifs].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
  const games = t.accuracies.length;
  const insights: Insight[] = [];
  const ranked = Object.entries(phases).sort((a, b) => b[1] - a[1]);
  if (ranked.length >= 2 && ranked[0][1] - ranked[ranked.length - 1][1] >= 4) {
    insights.push({
      kind: "good",
      title: `Strongest phase: ${ranked[0][0]}`,
      detail: `${ranked[0][1]}% accuracy in the ${ranked[0][0]}.`,
    });
    const low = ranked[ranked.length - 1];
    insights.push({ kind: "bad", title: `Weakest phase: ${low[0]}`, detail: `${low[1]}% accuracy in the ${low[0]}.` });
  }
  if (motifs[0] && motifs[0].count >= 2)
    insights.push({
      kind: "bad",
      title: `Misses ${motifs[0].label.toLowerCase()}`,
      detail: `${motifs[0].count} costly moves involved ${motifs[0].label.toLowerCase()} in ${games} games.`,
    });
  const perGame = (k: Classification) => (games ? t.counts[k] / games : 0);
  if (games >= 3 && perGame("Blunder") >= 1.5)
    insights.push({ kind: "bad", title: "Blunders often", detail: `${t.counts.Blunder} blunders in ${games} games.` });
  if (games >= 3 && perGame("Blunder") < 0.5)
    insights.push({ kind: "good", title: "Rarely blunders", detail: `Only ${t.counts.Blunder} blunders in ${games} games.` });
  if (t.counts.Brilliant + t.counts.Great >= Math.max(2, games / 2))
    insights.push({
      kind: "good",
      title: "Finds strong ideas",
      detail: `${t.counts.Brilliant} brilliant and ${t.counts.Great} great moves in ${games} games.`,
    });
  return {
    games,
    moves: t.moves,
    counts: t.counts,
    accuracy: avg(t.accuracies),
    phases,
    motifs,
    brilliantGames: t.brilliant,
    insights,
  };
}

/** Reviews `games` one after another, reporting totals after each game. */
export async function scanGames(
  games: ScoutGame[],
  engine: ReviewEngine,
  signal: AbortSignal,
  onGame: (scan: EngineScan, done: number) => void,
  onProgress?: (fraction: number) => void,
) {
  const totals = newTotals();
  let done = 0;
  for (const g of games) {
    if (signal.aborted) break;
    let data;
    try {
      data = importGame(g.pgn);
    } catch {
      done++;
      continue;
    }
    if (!data.moves.length) {
      done++;
      continue;
    }
    const review = await reviewGame(
      data,
      REVIEW_DEPTH,
      engine,
      (p) => onProgress?.((done + p.done / p.total) / games.length),
      signal,
      undefined,
      REVIEW_BUDGET_MS,
    );
    addReview(totals, review, g);
    done++;
    onGame(summarize(totals), done);
  }
  return summarize(totals);
}
