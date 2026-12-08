/* Daily goals and the streak. Every finished activity is logged locally; the
   goals and streak are derived from that log so they can never drift. */
import { localDay } from "../stats/model";

export type Activity = "game" | "review" | "puzzle" | "drill";
type Entry = { type: Activity; at: string };
const KEY = "aftermove.activity.v1";
export const EVENT = "aftermove-activity";

export const GOALS: { type: Activity; target: number; label: string; page: string }[] = [
  { type: "game", target: 1, label: "Play a game", page: "play" },
  { type: "review", target: 1, label: "Review a game", page: "review" },
  { type: "puzzle", target: 3, label: "Solve 3 puzzles", page: "puzzles" },
  { type: "drill", target: 1, label: "Finish a training drill", page: "train" },
];
/** A day counts toward the streak once this many goals are done. */
export const STREAK_GOALS = 2;

export function loadActivity(): Entry[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]") as Entry[];
  } catch {
    return [];
  }
}
export function logActivity(type: Activity, now = new Date()) {
  try {
    const all = [...loadActivity(), { type, at: now.toISOString() }].slice(-3000);
    localStorage.setItem(KEY, JSON.stringify(all));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    /* Goals are a nicety; never block the activity itself. */
  }
}

/* ——— weekly goals (Monday to Sunday, local time) ——— */
export const WEEKLY_GOALS: { type: Activity; target: number; label: string; page: string }[] = [
  { type: "game", target: 5, label: "Play 5 games", page: "play" },
  { type: "puzzle", target: 20, label: "Solve 20 puzzles", page: "puzzles" },
  { type: "review", target: 3, label: "Review 3 games", page: "review" },
  { type: "drill", target: 3, label: "Finish 3 training drills", page: "train" },
];
/** Monday 00:00 (local) of the week `d` is in. */
export function mondayOf(d: Date) {
  const m = new Date(d);
  m.setHours(0, 0, 0, 0);
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}
function weekGoals(entries: Entry[], monday: Date) {
  const end = new Date(monday);
  end.setDate(end.getDate() + 7);
  const inWeek = entries.filter((e) => {
    const t = new Date(e.at);
    return t >= monday && t < end;
  });
  return WEEKLY_GOALS.map((g) => {
    const count = inWeek.filter((e) => e.type === g.type).length;
    return { ...g, count, done: count >= g.target };
  });
}
export function weeklySummary(entries = loadActivity(), now = new Date()) {
  const monday = mondayOf(now);
  const goals = weekGoals(entries, monday);
  // Every week with all goals met, counted from the log.
  const weeks = [...new Set(entries.map((e) => mondayOf(new Date(e.at)).getTime()))].sort((a, b) => a - b);
  const complete = new Set(weeks.filter((w) => weekGoals(entries, new Date(w)).every((g) => g.done)));
  let streak = 0;
  const cursor = new Date(monday);
  // This week still counts as "in progress", so the streak may start last week.
  if (!complete.has(cursor.getTime())) cursor.setDate(cursor.getDate() - 7);
  while (complete.has(cursor.getTime())) {
    streak++;
    cursor.setDate(cursor.getDate() - 7);
  }
  const end = new Date(monday);
  end.setDate(end.getDate() + 7);
  return {
    goals,
    done: goals.filter((g) => g.done).length,
    allDone: goals.every((g) => g.done),
    weeksCompleted: complete.size,
    weekStreak: streak,
    daysLeft: Math.max(0, Math.ceil((end.getTime() - now.getTime()) / 86400000)),
  };
}

export function goalsFor(entries: Entry[], day: string) {
  return GOALS.map((g) => {
    const count = entries.filter(
      (e) => e.type === g.type && localDay(e.at) === day,
    ).length;
    return { ...g, count, done: count >= g.target };
  });
}
function metOn(entries: Entry[], day: string) {
  return goalsFor(entries, day).filter((g) => g.done).length >= STREAK_GOALS;
}
function shift(day: string, by: number) {
  const d = new Date(day + "T12:00:00");
  d.setDate(d.getDate() + by);
  return localDay(d);
}
export function dailySummary(entries = loadActivity(), now = new Date()) {
  const today = localDay(now);
  const goals = goalsFor(entries, today);
  // The streak survives until the end of today, so start from yesterday if
  // today's goals are not met yet.
  let cursor = metOn(entries, today) ? today : shift(today, -1),
    streak = 0;
  while (metOn(entries, cursor)) {
    streak++;
    cursor = shift(cursor, -1);
  }
  const metDays = [...new Set(entries.map((e) => localDay(e.at)))]
    .sort()
    .filter((day) => metOn(entries, day));
  let best = 0,
    run = 0;
  metDays.forEach((day, i) => {
    run = i && shift(metDays[i - 1], 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
  });
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = shift(today, i - 6);
    return { day, met: metOn(entries, day), active: entries.some((e) => localDay(e.at) === day) };
  });
  return {
    goals,
    done: goals.filter((g) => g.done).length,
    streak,
    best: Math.max(best, streak),
    todayMet: metOn(entries, today),
    week,
  };
}
