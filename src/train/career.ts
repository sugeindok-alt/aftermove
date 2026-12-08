/* Career mode: climb the bots one round at a time. Win to advance; beat Nova
   to become champion and start a harder season (faster clocks). */
import { BOTS, type Bot } from "../game/bots";

export type CareerResult = { season: number; round: number; botId: string; score: number; date: string };
export type Career = {
  season: number;
  /** Index into BOTS of the next opponent. */
  round: number;
  championships: number;
  results: CareerResult[];
};
export const CAREER_EVENT = "aftermove-career";
const KEY = "aftermove.career.v1";
export const ROUNDS = BOTS.length;
const fresh = (): Career => ({ season: 1, round: 0, championships: 0, results: [] });

export function loadCareer(): Career {
  try {
    return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return fresh();
  }
}
function save(c: Career) {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
    window.dispatchEvent(new Event(CAREER_EVENT));
  } catch {
    /* Career progress is optional. */
  }
}
/** Later seasons are faster: 10+0, then 5+3, then 3+2. */
export const seasonTime = (season: number) => (["10+0", "5+3", "3+2"] as const)[Math.min(2, season - 1)];
/** Alternate colours by round so you see both sides of the board. */
export const roundColor = (round: number): "w" | "b" => (round % 2 ? "b" : "w");
export const roundBot = (c: Career): Bot => BOTS[Math.min(c.round, ROUNDS - 1)];

export type RoundOutcome = { advanced: boolean; champion: boolean; career: Career; text: string };
/** Record a finished career game. Only a win advances. */
export function recordRound(score: number, now = new Date()): RoundOutcome {
  const c = loadCareer(),
    bot = roundBot(c);
  c.results = [
    ...c.results,
    { season: c.season, round: c.round, botId: bot.id, score, date: now.toISOString() },
  ].slice(-200);
  let advanced = false,
    champion = false;
  if (score === 1) {
    advanced = true;
    if (c.round >= ROUNDS - 1) {
      champion = true;
      c.championships++;
      c.season++;
      c.round = 0;
    } else c.round++;
  }
  save(c);
  return { advanced, champion, career: c, text: roundText(bot, score, champion, c) };
}
export function resetCareer() {
  save(fresh());
}
/** How many attempts the current round has taken so far. */
export const attemptsAt = (c: Career) =>
  c.results.filter((r) => r.season === c.season && r.round === c.round).length;

const INTROS: Record<string, string> = {
  pip: "Round one: Pip. A tiny fox with a big ego. Do not lose to a fox.",
  moss: "Moss is slow and patient. Rush, and the owl will punish you.",
  spark: "Spark throws pawns at you for fun. Take them. Then survive.",
  rook: "Rook doesn't blunder much. You'll have to actually make a plan.",
  ember: "Ember goes straight for your king. Castle, please. For me.",
  nova: "The final boss. Nova calculates like me, if I were a robot. Win this and you're champion.",
};
export const roundIntro = (c: Career) => {
  const bot = roundBot(c),
    tries = attemptsAt(c);
  const base = INTROS[bot.id] ?? `${bot.name} is next.`;
  return tries ? `${base} Attempt ${tries + 1}. No pressure. (Some pressure.)` : base;
};
function roundText(bot: Bot, score: number, champion: boolean, c: Career) {
  if (champion)
    return `CHAMPION! You beat all ${ROUNDS} bots. Season ${c.season} starts with faster clocks (${seasonTime(c.season)}).`;
  if (score === 1) return `${bot.name} is beaten. Next up: ${roundBot(c).name}.`;
  if (score === 0.5) return `A draw with ${bot.name}. Close, but the ladder only counts wins. Again.`;
  return `${bot.name} got you. Review it, then go again. I believe in you. Mostly.`;
}
