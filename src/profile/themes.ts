/* Board themes as rewards: four themes unlock through badges. */
import type { BoardTheme } from "../components/Board";
import { evaluate, loadContext } from "./achievements";

export const THEME_UNLOCKS: Partial<Record<BoardTheme, { badge: string; hint: string }>> = {
  ocean: { badge: "puzzles-10", hint: "Solve 10 puzzles" },
  rose: { badge: "streak-3", hint: "Reach a 3-day streak" },
  lavender: { badge: "weekly-1", hint: "Complete every weekly goal" },
  midnight: { badge: "online-win", hint: "Win an online game" },
};

/** Themes you can pick right now (plus the one already in use). */
export function unlockedThemes(current?: BoardTheme): Set<BoardTheme> {
  const done = new Set(
    evaluate(loadContext())
      .filter((a) => a.unlocked)
      .map((a) => a.id),
  );
  const out = new Set<BoardTheme>();
  for (const [t, rule] of Object.entries(THEME_UNLOCKS) as [BoardTheme, { badge: string }][])
    if (done.has(rule.badge)) out.add(t);
  if (current) out.add(current);
  return out;
}
export const isRewardTheme = (t: BoardTheme) => !!THEME_UNLOCKS[t];
