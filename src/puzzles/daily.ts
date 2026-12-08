/* The daily puzzle: the same puzzle for everyone on the same date (picked
   deterministically from the bundled Lichess pack), with a shareable grid. */
import type { Puzzle } from "./model";
import { localDay } from "../stats/model";

export type Mark = "ok" | "miss" | "hint";
export type DailyEntry = { marks: Mark[]; solved: boolean; done: boolean; at?: string };
export type DailyLog = Record<string, DailyEntry>;
const KEY = "aftermove.daily.v1";
export const DAILY_EVENT = "aftermove-daily";
/** Daily #1. */
const EPOCH = new Date(2026, 10, 26);

export function dailyNumber(date = new Date()) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((day.getTime() - EPOCH.getTime()) / 86400000) + 1;
}
/** FNV-1a: tiny, stable across browsers. */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
/** A medium puzzle with at least two moves to find, the same for everyone. */
export function pickDaily(bank: Puzzle[], date = new Date()): Puzzle | undefined {
  const pool = bank
    .filter((p) => p.line.length >= 3 && p.rating >= 1200 && p.rating <= 2100)
    .sort((a, b) => a.id.localeCompare(b.id));
  const list = pool.length ? pool : bank;
  if (!list.length) return;
  return list[hash("aftermove-daily:" + localDay(date)) % list.length];
}

export function loadDaily(): DailyLog {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}
export function saveDailyEntry(day: string, entry: DailyEntry) {
  const all = loadDaily();
  all[day] = entry;
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
    window.dispatchEvent(new Event(DAILY_EVENT));
  } catch {
    /* Applies for this visit. */
  }
}
export const dailySolvedCount = (log = loadDaily()) =>
  Object.values(log).filter((e) => e.solved).length;

/** Consecutive days solved, counting today if solved, else from yesterday. */
export function dailyStreak(log: DailyLog, now = new Date()) {
  const cursor = new Date(now);
  if (!log[localDay(cursor)]?.solved) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (log[localDay(cursor)]?.solved) {
    n++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}

/** Plain text marks for the shared grid: solved move, miss, hint. */
const SQUARE: Record<Mark, string> = { ok: "■", miss: "×", hint: "?" };
export function shareText(entry: DailyEntry, number: number, streak: number) {
  const grid = entry.marks.map((m) => SQUARE[m]).join(" ");
  const misses = entry.marks.filter((m) => m !== "ok").length;
  const line = !entry.solved
    ? "Solution shown."
    : misses === 0
      ? "Flawless."
      : `Solved with ${misses} slip${misses === 1 ? "" : "s"}.`;
  return [
    `Aftermove Daily #${number}`,
    grid,
    line + (streak > 1 ? ` ${streak}-day streak.` : ""),
  ].join("\n");
}
export function dailyComment(entry: DailyEntry): string {
  if (!entry.done) return "One puzzle a day. Same one for everyone. No pressure, but everyone will know.";
  if (!entry.solved) return "I'll be honest: that one beat you. Come back tomorrow.";
  const misses = entry.marks.filter((m) => m !== "ok").length;
  if (!misses) return "Clean solve. I'd post that grid if I were you.";
  if (misses <= 2) return "Got there. A little red on the grid builds character.";
  return "Solved! Eventually. The grid tells the whole story, sadly.";
}
