/* How two copies of the same saved data combine when both devices changed it.
   Pure functions on JSON strings, so they are easy to test. Keys without a
   merger use "newest wins". */
import { DELETED_GAMES } from "./keys";

type Json = Record<string, unknown>;
const parse = <T>(s: string, fallback: T): T => {
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
};

type Game = { id: string; date?: string; review?: unknown; accuracy?: unknown };
/** Union of both game lists by id; a reviewed copy beats an unreviewed one. */
export function mergeGames(a: string, b: string, deleted: string[] = []) {
  const gone = new Set(deleted),
    byId = new Map<string, Game>();
  for (const g of [...parse<Game[]>(a, []), ...parse<Game[]>(b, [])]) {
    if (!g?.id || gone.has(g.id)) continue;
    const have = byId.get(g.id);
    if (!have || (!have.review && g.review) || (!have.accuracy && g.accuracy)) byId.set(g.id, g);
  }
  return JSON.stringify(
    [...byId.values()].sort((x, y) => String(y.date ?? "").localeCompare(String(x.date ?? ""))),
  );
}
/** Achievements: keep every unlock, with its earliest date. */
export function mergeDates(a: string, b: string) {
  const out = { ...parse<Record<string, string>>(a, {}) };
  for (const [k, v] of Object.entries(parse<Record<string, string>>(b, {})))
    if (!out[k] || v < out[k]) out[k] = v;
  return JSON.stringify(out);
}
/** Activity log: union of entries, oldest first. */
export function mergeActivity(a: string, b: string) {
  const seen = new Set<string>(),
    out: { type: string; at: string }[] = [];
  for (const e of [...parse<{ type: string; at: string }[]>(a, []), ...parse<{ type: string; at: string }[]>(b, [])]) {
    const key = e?.type + "@" + e?.at;
    if (!e?.at || seen.has(key)) continue;
    seen.add(key);
    out.push(e);
  }
  return JSON.stringify(out.sort((x, y) => x.at.localeCompare(y.at)).slice(-3000));
}
type Puzzles = {
  rating: number;
  highScore: number;
  schedules: Record<string, { due: number }>;
  attempts: { id: string; date: string }[];
};
/** Puzzles: all attempts, best Rush score, the later schedule and the latest rating. */
export function mergePuzzles(a: string, b: string) {
  const x = parse<Partial<Puzzles>>(a, {}),
    y = parse<Partial<Puzzles>>(b, {});
  const attempts = new Map<string, { id: string; date: string }>();
  for (const t of [...(x.attempts ?? []), ...(y.attempts ?? [])]) attempts.set(t.id + "@" + t.date, t);
  const all = [...attempts.values()].sort((p, q) => p.date.localeCompare(q.date));
  const lastX = x.attempts?.at(-1)?.date ?? "",
    lastY = y.attempts?.at(-1)?.date ?? "";
  const schedules = { ...(x.schedules ?? {}) };
  for (const [id, s] of Object.entries(y.schedules ?? {}))
    if (!schedules[id] || s.due > schedules[id].due) schedules[id] = s;
  return JSON.stringify({
    ...x,
    ...y,
    rating: (lastY > lastX ? y.rating : x.rating) ?? y.rating ?? 1500,
    highScore: Math.max(x.highScore ?? 0, y.highScore ?? 0),
    schedules,
    attempts: all.slice(-5000),
  });
}
/** A plain list of ids (e.g. deleted games): union. */
export function mergeList(a: string, b: string) {
  return JSON.stringify([...new Set([...parse<string[]>(a, []), ...parse<string[]>(b, [])])].slice(-1000));
}
/** Per-key records: numbers take the larger value, objects merge one level down. */
export function mergeRecords(a: string, b: string) {
  const x = parse<Json>(a, {}),
    y = parse<Json>(b, {});
  const out: Json = { ...x };
  for (const [k, v] of Object.entries(y)) {
    const have = out[k];
    if (typeof v === "number" && typeof have === "number") out[k] = Math.max(have, v);
    else if (v && typeof v === "object" && have && typeof have === "object" && !Array.isArray(v))
      out[k] = { ...(have as Json), ...(v as Json) };
    else if (have === undefined) out[k] = v;
  }
  return JSON.stringify(out);
}

export const MERGERS: Record<string, (local: string, remote: string, deleted: string[]) => string> = {
  "aftermove.games.v1": mergeGames,
  "aftermove.achievements.v1": mergeDates,
  "aftermove.activity.v1": mergeActivity,
  "aftermove.puzzles.v1": mergePuzzles,
  "aftermove.records.v1": mergeRecords,
  "aftermove.opening-trainer.v1": mergeRecords,
  "aftermove.openings-learn.v1": mergeRecords,
  [DELETED_GAMES]: mergeList,
};
