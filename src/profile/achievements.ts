/* Achievements are derived from data the app already keeps, so they can't
   drift. Only the first-unlocked date is stored separately. */
import { loadHistory, type SavedGame } from "../game/history";
import { loadProgress, type Progress as PuzzleProgress } from "../puzzles/model";
import { humanSide, gameScore } from "../stats/model";
import { dailySummary, loadActivity, weeklySummary } from "../train/daily";
import { loadCourses } from "../train/courses";
import { DRILLS, loadDrillProgress, type DrillProgress } from "../train/endgames";
import { loadOpeningProgress, type OpeningProgress } from "../train/openings";
import { BOTS } from "../game/bots";
import { loadRecords, type Records } from "./records";
import { loadCareer, type Career } from "../train/career";
import { dailySolvedCount } from "../puzzles/daily";

export type Context = {
  games: SavedGame[];
  puzzles: PuzzleProgress;
  bestStreak: number;
  drills: DrillProgress;
  openings: OpeningProgress;
  records: Records;
  career?: Career;
  /** Daily puzzles solved. */
  daily?: number;
  /** Weeks with every weekly goal met. */
  weeks?: number;
  /** Opening courses mastered. */
  coursesMastered?: number;
};
export type Achievement = {
  id: string;
  name: string;
  description: string;
  icon: string;
  tier: "bronze" | "silver" | "gold";
  progress: (c: Context) => [number, number];
};

const yourMoves = (c: Context) =>
  c.games.flatMap((g) => {
    const side = humanSide(g);
    return side && g.review ? g.review.moves.filter((m) => m.color === side) : [];
  });
const wins = (c: Context) =>
  c.games.filter((g) => {
    const side = humanSide(g);
    return side && gameScore(g.result, side) === 1;
  });
const solved = (c: Context) =>
  c.puzzles.attempts.filter((a) => a.correct || a.solvedAt).length;
const played = (c: Context) =>
  c.games.filter((g) => g.reason !== "Imported review" && g.moves.length).length;

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first-game", name: "First steps", description: "Finish a game", icon: "flag", tier: "bronze", progress: (c) => [Math.min(1, played(c)), 1] },
  { id: "first-win", name: "Winner winner", description: "Win a game", icon: "trophy", tier: "bronze", progress: (c) => [Math.min(1, wins(c).length), 1] },
  { id: "first-brilliant", name: "Galaxy brain", description: "Play a brilliant move", icon: "sparkles", tier: "silver", progress: (c) => [Math.min(1, yourMoves(c).filter((m) => m.classification === "Brilliant").length), 1] },
  { id: "brilliant-5", name: "Sacrifice addict", description: "Play 5 brilliant moves", icon: "gem", tier: "gold", progress: (c) => [Math.min(5, yourMoves(c).filter((m) => m.classification === "Brilliant").length), 5] },
  { id: "accuracy-90", name: "Machine mode", description: "Score 90% accuracy in a game of 20+ moves", icon: "target", tier: "silver", progress: (c) => [c.games.some((g) => { const s = humanSide(g); const a = g.accuracy || g.review?.accuracy; return s && a && a[s] >= 90 && g.moves.length >= 40; }) ? 1 : 0, 1] },
  { id: "beat-nova", name: "Star slayer", description: "Beat Nova (2300)", icon: "star", tier: "gold", progress: (c) => [wins(c).some((g) => g.botId === "nova") ? 1 : 0, 1] },
  { id: "beat-all-bots", name: "Bot buster", description: "Beat every bot at least once", icon: "bot", tier: "gold", progress: (c) => { const beaten = new Set(wins(c).map((g) => g.botId).filter(Boolean)); return [BOTS.filter((b) => beaten.has(b.id)).length, BOTS.length]; } },
  { id: "reviews-10", name: "Self-reflection", description: "Review 10 of your games", icon: "search", tier: "silver", progress: (c) => [Math.min(10, c.games.filter((g) => humanSide(g) && g.review).length), 10] },
  { id: "puzzles-10", name: "Puzzled", description: "Solve 10 puzzles", icon: "puzzle", tier: "bronze", progress: (c) => [Math.min(10, solved(c)), 10] },
  { id: "puzzles-100", name: "Pattern hunter", description: "Solve 100 puzzles", icon: "brain", tier: "gold", progress: (c) => [Math.min(100, solved(c)), 100] },
  { id: "rush-15", name: "Speed demon", description: "Score 15 in Puzzle Rush", icon: "zap", tier: "silver", progress: (c) => [Math.min(15, c.puzzles.highScore), 15] },
  { id: "streak-3", name: "On fire", description: "Reach a 3-day streak", icon: "flame", tier: "bronze", progress: (c) => [Math.min(3, c.bestStreak), 3] },
  { id: "streak-10", name: "Unstoppable", description: "Reach a 10-day streak", icon: "crown", tier: "gold", progress: (c) => [Math.min(10, c.bestStreak), 10] },
  { id: "lucena", name: "Bridge builder", description: "Solve the Lucena drill", icon: "castle", tier: "silver", progress: (c) => [c.drills.lucena ? 1 : 0, 1] },
  { id: "philidor", name: "The wall", description: "Hold the Philidor draw", icon: "shield", tier: "silver", progress: (c) => [c.drills.philidor ? 1 : 0, 1] },
  { id: "endgame-all", name: "Endgame professor", description: "Solve every endgame drill", icon: "graduation", tier: "gold", progress: (c) => [DRILLS.filter((d) => c.drills[d.id]).length, DRILLS.length] },
  { id: "opening-perfect", name: "Theory nerd", description: "Finish an opening run with no slips", icon: "book", tier: "bronze", progress: (c) => [Object.values(c.openings).some((o) => o.perfect > 0) ? 1 : 0, 1] },
  { id: "openings-5", name: "Repertoire", description: "Train 5 different openings", icon: "library", tier: "silver", progress: (c) => [Math.min(5, Object.keys(c.openings).length), 5] },
  { id: "career-halfway", name: "Climbing", description: "Reach round 4 in Career", icon: "trending", tier: "silver", progress: (c) => [c.career ? (c.career.championships ? 3 : Math.min(3, c.career.round)) : 0, 3] },
  { id: "career-champion", name: "Champion", description: "Beat all six bots in Career", icon: "medal", tier: "gold", progress: (c) => [Math.min(1, c.career?.championships ?? 0), 1] },
  { id: "online-win", name: "Real human, real win", description: "Win an online game", icon: "globe", tier: "silver", progress: (c) => [Math.min(1, wins(c).filter((g) => g.online).length), 1] },
  { id: "daily-7", name: "Daily habit", description: "Solve 7 daily puzzles", icon: "calendar", tier: "silver", progress: (c) => [Math.min(7, c.daily ?? 0), 7] },
  { id: "weekly-1", name: "Week warrior", description: "Complete every weekly goal", icon: "calendar-check", tier: "silver", progress: (c) => [Math.min(1, c.weeks ?? 0), 1] },
  { id: "weekly-4", name: "Habit formed", description: "Complete the weekly goals 4 times", icon: "calendar-range", tier: "gold", progress: (c) => [Math.min(4, c.weeks ?? 0), 4] },
  { id: "course-1", name: "Opening student", description: "Master an opening course", icon: "graduation", tier: "bronze", progress: (c) => [Math.min(1, c.coursesMastered ?? 0), 1] },
  { id: "course-5", name: "Opening scholar", description: "Master 5 opening courses", icon: "scroll", tier: "gold", progress: (c) => [Math.min(5, c.coursesMastered ?? 0), 5] },
  { id: "guess-80", name: "Grandmaster mind", description: "Score 80% in Guess the move", icon: "eye", tier: "gold", progress: (c) => [Object.values(c.records.guess).some((p) => p >= 80) ? 1 : 0, 1] },
];

export function loadContext(): Context {
  return {
    games: loadHistory(),
    puzzles: loadProgress(),
    bestStreak: dailySummary(loadActivity()).best,
    drills: loadDrillProgress(),
    openings: loadOpeningProgress(),
    records: loadRecords(),
    career: loadCareer(),
    daily: dailySolvedCount(),
    weeks: weeklySummary().weeksCompleted,
    coursesMastered: Object.values(loadCourses()).filter((p) => p.level >= 3).length,
  };
}

const KEY = "aftermove.achievements.v1";
function loadUnlocked(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}
export type AchievementState = Achievement & {
  value: number;
  target: number;
  unlocked: boolean;
  unlockedAt?: string;
};
export function evaluate(c: Context, unlocked = loadUnlocked()): AchievementState[] {
  return ACHIEVEMENTS.map((a) => {
    const [value, target] = a.progress(c);
    return {
      ...a,
      value,
      target,
      unlocked: value >= target || !!unlocked[a.id],
      unlockedAt: unlocked[a.id],
    };
  });
}
/** Store first-unlock dates; returns achievements unlocked just now. */
export function syncAchievements(c = loadContext(), now = new Date()) {
  const stored = loadUnlocked();
  const fresh = evaluate(c, stored).filter((a) => a.unlocked && !stored[a.id]);
  if (fresh.length) {
    for (const a of fresh) stored[a.id] = now.toISOString();
    try {
      localStorage.setItem(KEY, JSON.stringify(stored));
    } catch {
      /* Unlock dates are optional. */
    }
  }
  return { all: evaluate(c, stored), fresh };
}
