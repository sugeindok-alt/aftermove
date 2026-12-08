/* Opening trainer: drill the book lines of one opening family. The trainer
   plays the other side from the book; you must find a book move each turn. */
import book from "../review/openings.json";

export type Family = {
  name: string;
  eco: string;
  lines: { name: string; moves: string[] }[];
  /** Which side the family is usually studied for (defenses → Black). */
  side: "w" | "b";
};

const isDefense = (name: string) =>
  /defen[cs]e|counter|gambit declined|sicilian|french|caro|pirc|alekhine|scandinavian|dutch|grünfeld|grunfeld|nimzo|indian|benoni|slav|modern|philidor|petrov|benko|budapest/i.test(
    name,
  ) && !/king's indian attack|queen's indian attack/i.test(name);

export const FAMILIES: Family[] = (() => {
  const map = new Map<string, Family>();
  for (const o of book as { eco: string; name: string; moves: string }[]) {
    const name = o.name.split(":")[0].trim();
    const family = map.get(name) ?? {
      name,
      eco: o.eco,
      lines: [],
      side: isDefense(name) ? ("b" as const) : ("w" as const),
    };
    family.lines.push({ name: o.name, moves: o.moves.split(" ") });
    map.set(name, family);
  }
  return [...map.values()].sort(
    (a, b) => b.lines.length - a.lines.length || a.name.localeCompare(b.name),
  );
})();
export const findFamily = (name: string) =>
  FAMILIES.find((f) => f.name === name);

/** Book continuations after `played`, weighted by how many lines use them. */
export function bookMoves(family: Family, played: string[]) {
  const counts = new Map<string, number>();
  for (const line of family.lines) {
    if (line.moves.length <= played.length) continue;
    if (played.every((m, i) => line.moves[i] === m)) {
      const next = line.moves[played.length];
      counts.set(next, (counts.get(next) || 0) + 1);
    }
  }
  return counts;
}
/** The trainer's reply: a book move, more popular lines more often. */
export function pickBookReply(
  family: Family,
  played: string[],
  random = Math.random,
) {
  const options = [...bookMoves(family, played)];
  if (!options.length) return;
  const total = options.reduce((s, [, n]) => s + n, 0);
  let roll = random() * total;
  for (const [move, n] of options) {
    roll -= n;
    if (roll < 0) return move;
  }
  return options[0][0];
}
/** The deepest named line that matches what was played. */
export function lineName(family: Family, played: string[]) {
  let best: Family["lines"][number] | undefined;
  for (const line of family.lines)
    if (
      line.moves.length <= played.length &&
      line.moves.every((m, i) => played[i] === m) &&
      (!best || line.moves.length > best.moves.length)
    )
      best = line;
  return best?.name ?? family.name;
}

export type OpeningProgress = Record<
  string,
  { runs: number; perfect: number; last?: string }
>;
const KEY = "aftermove.opening-trainer.v1";
export function loadOpeningProgress(): OpeningProgress {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}
export function recordOpeningRun(family: string, mistakes: number) {
  const all = loadOpeningProgress();
  const row = all[family] ?? { runs: 0, perfect: 0 };
  all[family] = {
    runs: row.runs + 1,
    perfect: row.perfect + (mistakes === 0 ? 1 : 0),
    last: new Date().toISOString(),
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* Progress is optional. */
  }
  return all;
}
