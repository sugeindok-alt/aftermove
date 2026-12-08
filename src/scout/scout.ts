/* Scout a chess.com player: profile, ratings and what their recent games say
   about them (results, openings, how they win and lose). Only the username
   typed is sent, and only to chess.com's public API. The engine part (move
   labels such as Brilliant) is added separately by engine-scan.ts. */
import { importGame } from "../game/chess";
import { openingAt } from "../review/openings";

export type Outcome = "win" | "loss" | "draw";
export type TimeClass = "bullet" | "blitz" | "rapid" | "daily";

type RawPlayer = { username: string; rating?: number; result: string };
export type RawGame = {
  url?: string;
  pgn?: string;
  end_time?: number;
  time_class?: string;
  time_control?: string;
  rules?: string;
  uuid?: string;
  eco?: string;
  rated?: boolean;
  accuracies?: { white?: number; black?: number };
  white: RawPlayer;
  black: RawPlayer;
};
type RatingStat = {
  last?: { rating: number; date?: number };
  best?: { rating: number; date?: number; game?: string };
  record?: { win: number; loss: number; draw: number };
};
export type RawStats = Partial<Record<"chess_bullet" | "chess_blitz" | "chess_rapid" | "chess_daily", RatingStat>> & {
  tactics?: { highest?: { rating: number }; lowest?: { rating: number } };
  puzzle_rush?: { best?: { score: number; total_attempts?: number } };
  fide?: number;
};
export type RawProfile = {
  username: string;
  name?: string;
  title?: string;
  avatar?: string;
  country?: string;
  followers?: number;
  joined?: number;
  last_online?: number;
  league?: string;
  url?: string;
  status?: string;
};

export type ScoutGame = {
  id: string;
  url?: string;
  pgn: string;
  date: string;
  timeClass: string;
  color: "w" | "b";
  outcome: Outcome;
  /** How the game ended, from the player's side: "checkmated", "timeout", "resigned"... */
  ending: string;
  rating?: number;
  opponent: string;
  opponentRating?: number;
  opening: string;
  family: string;
  moves: number;
  /** chess.com's own accuracy, when the game was reviewed there. */
  accuracy?: number;
};

const DRAWS = ["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"];

/** "https://www.chess.com/openings/Sicilian-Defense-Alapin-Variation-2...Nf6" → "Sicilian Defense Alapin Variation". */
export function openingFromEcoUrl(url?: string) {
  if (!url) return undefined;
  const slug = url.split("/").pop() ?? "";
  const name = slug
    .replace(/-\d.*$/, "")
    .replace(/-/g, " ")
    .replace(/\s+(with|and|the)$/i, "")
    .trim();
  return name || undefined;
}
const FAMILY_END = /\b(Opening|Defense|Defence|Game|Gambit|Attack|System|Variation)\b/;
/** The broad opening: "Sicilian Defense Alapin Variation" → "Sicilian Defense". */
export function openingFamily(name: string) {
  const m = FAMILY_END.exec(name);
  return m ? name.slice(0, m.index + m[0].length) : name.split(" ").slice(0, 2).join(" ");
}

export function toScoutGames(raw: RawGame[], user: string): ScoutGame[] {
  const me = user.toLowerCase();
  const out: ScoutGame[] = [];
  for (const g of raw) {
    if (!g.pgn || (g.rules ?? "chess") !== "chess") continue;
    const color = g.white.username.toLowerCase() === me ? "w" : g.black.username.toLowerCase() === me ? "b" : undefined;
    if (!color) continue;
    const mine = color === "w" ? g.white : g.black;
    const theirs = color === "w" ? g.black : g.white;
    const outcome: Outcome =
      mine.result === "win" ? "win" : DRAWS.includes(mine.result) ? "draw" : "loss";
    let opening = openingFromEcoUrl(g.eco);
    let moves = 0;
    try {
      const data = importGame(g.pgn);
      moves = Math.ceil(data.moves.length / 2);
      opening ??= openingAt(data.initialFen, data.moves)?.name;
    } catch {
      /* A PGN chess.js can't read still counts for results. */
    }
    opening ??= "Unknown opening";
    const acc = color === "w" ? g.accuracies?.white : g.accuracies?.black;
    out.push({
      id: g.uuid || g.url || String(g.end_time),
      url: g.url,
      pgn: g.pgn,
      date: new Date((g.end_time ?? 0) * 1000).toISOString(),
      timeClass: g.time_class ?? "unknown",
      color,
      outcome,
      ending: outcome === "win" ? theirs.result : mine.result,
      rating: mine.rating,
      opponent: theirs.username,
      opponentRating: theirs.rating,
      opening,
      family: openingFamily(opening),
      moves,
      accuracy: typeof acc === "number" ? acc : undefined,
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export type Record3 = { win: number; loss: number; draw: number; games: number; score: number };
function record(games: ScoutGame[]): Record3 {
  const win = games.filter((g) => g.outcome === "win").length;
  const loss = games.filter((g) => g.outcome === "loss").length;
  const draw = games.length - win - loss;
  return {
    win,
    loss,
    draw,
    games: games.length,
    score: games.length ? Math.round(((win + draw / 2) / games.length) * 100) : 0,
  };
}

export type OpeningRow = { name: string; color: "w" | "b"; record: Record3; accuracy?: number };
export type Insight = { kind: "good" | "bad"; title: string; detail: string };
export type Scouting = {
  games: number;
  overall: Record3;
  byColor: Record<"w" | "b", Record3>;
  byTime: { timeClass: string; record: Record3 }[];
  openings: OpeningRow[];
  endings: { wins: Record<string, number>; losses: Record<string, number> };
  vsHigher: Record3;
  vsLower: Record3;
  averageAccuracy?: number;
  accuracyGames: number;
  insights: Insight[];
};

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined);
const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
const count = (xs: string[]) =>
  xs.reduce<Record<string, number>>((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {});

export function scout(games: ScoutGame[]): Scouting {
  const byColor = { w: record(games.filter((g) => g.color === "w")), b: record(games.filter((g) => g.color === "b")) };
  const classes = [...new Set(games.map((g) => g.timeClass))];
  const byTime = classes
    .map((timeClass) => ({ timeClass, record: record(games.filter((g) => g.timeClass === timeClass)) }))
    .sort((a, b) => b.record.games - a.record.games);
  const openingKeys = new Map<string, ScoutGame[]>();
  for (const g of games) {
    const key = `${g.color}|${g.family}`;
    openingKeys.set(key, [...(openingKeys.get(key) ?? []), g]);
  }
  const openings: OpeningRow[] = [...openingKeys].map(([key, gs]) => ({
    name: key.slice(2),
    color: key[0] as "w" | "b",
    record: record(gs),
    accuracy: mean(gs.flatMap((g) => (g.accuracy === undefined ? [] : [g.accuracy]))),
  }));
  openings.sort((a, b) => b.record.games - a.record.games || b.record.score - a.record.score);
  const rated = games.filter((g) => g.rating && g.opponentRating);
  const vsHigher = record(rated.filter((g) => g.opponentRating! > g.rating! + 50));
  const vsLower = record(rated.filter((g) => g.opponentRating! < g.rating! - 50));
  const accs = games.flatMap((g) => (g.accuracy === undefined ? [] : [g.accuracy]));
  const endings = {
    wins: count(games.filter((g) => g.outcome === "win").map((g) => g.ending)),
    losses: count(games.filter((g) => g.outcome === "loss").map((g) => g.ending)),
  };
  const result: Scouting = {
    games: games.length,
    overall: record(games),
    byColor,
    byTime,
    openings,
    endings,
    vsHigher,
    vsLower,
    averageAccuracy: mean(accs),
    accuracyGames: accs.length,
    insights: [],
  };
  result.insights = insightsFrom(result, games);
  return result;
}

/** Plain-language strengths and weaknesses from results alone. */
function insightsFrom(s: Scouting, games: ScoutGame[]): Insight[] {
  const out: Insight[] = [];
  if (s.games < 5) return out;
  const losses = s.overall.loss;
  const wins = s.overall.win;
  const { w, b } = s.byColor;
  if (w.games >= 5 && b.games >= 5 && Math.abs(w.score - b.score) >= 12) {
    const better = w.score > b.score ? "White" : "Black";
    const worse = better === "White" ? "Black" : "White";
    out.push({
      kind: "good",
      title: `Stronger with ${better}`,
      detail: `Scores ${Math.max(w.score, b.score)}% with ${better} against ${Math.min(w.score, b.score)}% with ${worse}.`,
    });
  }
  const timeouts = s.endings.losses.timeout ?? 0;
  if (losses >= 4 && timeouts / losses >= 0.25)
    out.push({
      kind: "bad",
      title: "Loses on time",
      detail: `${pct(timeouts, losses)}% of losses (${timeouts} of ${losses}) came from running out of time.`,
    });
  const flagged = s.endings.wins.timeout ?? 0;
  if (wins >= 4 && flagged / wins >= 0.25)
    out.push({
      kind: "good",
      title: "Strong on the clock",
      detail: `${pct(flagged, wins)}% of wins came from the opponent running out of time.`,
    });
  const mated = s.endings.losses.checkmated ?? 0;
  if (losses >= 4 && mated / losses >= 0.3)
    out.push({
      kind: "bad",
      title: "Misses mating attacks",
      detail: `${pct(mated, losses)}% of losses ended in checkmate. King safety is worth practising.`,
    });
  const mates = s.endings.wins.checkmated ?? 0;
  if (wins >= 4 && mates / wins >= 0.3)
    out.push({
      kind: "good",
      title: "Finishes with mate",
      detail: `${pct(mates, wins)}% of wins were checkmates.`,
    });
  const early = games.filter((g) => g.outcome === "loss" && g.moves > 0 && g.moves <= 25).length;
  if (losses >= 4 && early / losses >= 0.4)
    out.push({
      kind: "bad",
      title: "Loses early",
      detail: `${early} of ${losses} losses were over within 25 moves, often an opening or tactical slip.`,
    });
  if (s.vsHigher.games >= 4 && s.vsHigher.score >= 45)
    out.push({
      kind: "good",
      title: "Beats stronger players",
      detail: `Scores ${s.vsHigher.score}% against higher-rated opponents (${s.vsHigher.games} games).`,
    });
  if (s.vsLower.games >= 4 && s.vsLower.score <= 55)
    out.push({
      kind: "bad",
      title: "Drops points to lower-rated players",
      detail: `Only ${s.vsLower.score}% against lower-rated opponents (${s.vsLower.games} games).`,
    });
  const solid = s.openings.filter((o) => o.record.games >= 3);
  const best = [...solid].sort((a, b) => b.record.score - a.record.score)[0];
  const worst = [...solid].sort((a, b) => a.record.score - b.record.score)[0];
  if (best && best.record.score >= 60)
    out.push({
      kind: "good",
      title: `Best opening: ${best.name}`,
      detail: `${best.record.score}% as ${best.color === "w" ? "White" : "Black"} over ${best.record.games} games.`,
    });
  if (worst && worst !== best && worst.record.score <= 40)
    out.push({
      kind: "bad",
      title: `Struggles in the ${worst.name}`,
      detail: `${worst.record.score}% as ${worst.color === "w" ? "White" : "Black"} over ${worst.record.games} games.`,
    });
  const times = s.byTime.filter((t) => t.record.games >= 5);
  if (times.length >= 2) {
    const sorted = [...times].sort((a, b) => b.record.score - a.record.score);
    const top = sorted[0], low = sorted[sorted.length - 1];
    if (top.record.score - low.record.score >= 15)
      out.push({
        kind: "good",
        title: `Best at ${top.timeClass}`,
        detail: `${top.record.score}% in ${top.timeClass} against ${low.record.score}% in ${low.timeClass}.`,
      });
  }
  return out;
}

const clean = (name: string) => name.trim().replace(/^@/, "").toLowerCase();
export const validUsername = (name: string) => /^[A-Za-z0-9_-]{2,30}$/.test(name.trim().replace(/^@/, ""));

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T | undefined> {
  const r = await fetch(url, { signal });
  if (r.status === 404) return undefined;
  if (r.status === 429) throw new Error("chess.com is rate limiting requests. Try again in a minute.");
  if (!r.ok) throw new Error("Could not reach chess.com. Try again.");
  return (await r.json()) as T;
}

export type PlayerData = { profile: RawProfile; stats: RawStats; games: ScoutGame[] };

/** Profile, ratings and up to `limit` recent games (newest months first). */
export async function fetchPlayer(user: string, signal?: AbortSignal, limit = 100): Promise<PlayerData> {
  const name = clean(user);
  const base = `https://api.chess.com/pub/player/${encodeURIComponent(name)}`;
  const profile = await getJson<RawProfile>(base, signal);
  if (!profile) throw new Error("No chess.com player with that username.");
  const [stats, archives] = await Promise.all([
    getJson<RawStats>(`${base}/stats`, signal),
    getJson<{ archives: string[] }>(`${base}/games/archives`, signal),
  ]);
  const raw: RawGame[] = [];
  for (const url of [...(archives?.archives ?? [])].reverse().slice(0, 6)) {
    const month = await getJson<{ games: RawGame[] }>(url, signal);
    if (month) raw.push(...month.games);
    if (toScoutGames(raw, name).length >= limit) break;
  }
  return { profile, stats: stats ?? {}, games: toScoutGames(raw, name).slice(0, limit) };
}
