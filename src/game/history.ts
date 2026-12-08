import type { GameData } from "./chess";
import type { Review } from "../review/review";
import { DELETED_GAMES } from "../sync/keys";
export type SavedGame = GameData & {
  id: string;
  date: string;
  opponent: string;
  result: string;
  reason: string;
  accuracy?: { w: number; b: number };
  review?: Review;
  humanColor?: "w" | "b";
  botId?: string;
  /** Online game against a real player: their name and rating. */
  online?: { opponent: string; rating?: number };
  /** Career round this game was played in (1-based), if any. */
  careerRound?: number;
};
const KEY = "aftermove.games.v1";
/** Win, loss or draw from your side; undefined for imports and unfinished games. */
export function gameOutcome(g: SavedGame): "win" | "loss" | "draw" | undefined {
  if (g.result === "1/2-1/2") return "draw";
  if (!g.humanColor || (g.result !== "1-0" && g.result !== "0-1")) return;
  return (g.result === "1-0") === (g.humanColor === "w") ? "win" : "loss";
}
/** Your W/D/L across games matching `filter`. */
export function record(filter: (g: SavedGame) => boolean, games = loadHistory()) {
  const r = { win: 0, draw: 0, loss: 0 };
  for (const g of games) {
    if (!filter(g)) continue;
    const o = gameOutcome(g);
    if (o) r[o]++;
  }
  return r;
}
export function loadHistory(): SavedGame[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]") as SavedGame[];
  } catch {
    return [];
  }
}
export function saveGame(game: SavedGame) {
  const all = loadHistory();
  const index = all.findIndex((g) => g.id === game.id);
  if (index >= 0) all[index] = game;
  else all.unshift(game);
  localStorage.setItem(KEY, JSON.stringify(all));
  window.dispatchEvent(new Event("aftermove-history"));
}
export function deleteGame(id: string) {
  localStorage.setItem(
    KEY,
    JSON.stringify(loadHistory().filter((g) => g.id !== id)),
  );
  // Remember the deletion so syncing with another device doesn't restore it.
  try {
    const gone = JSON.parse(localStorage.getItem(DELETED_GAMES) || "[]") as string[];
    if (!gone.includes(id))
      localStorage.setItem(DELETED_GAMES, JSON.stringify([...gone, id].slice(-500)));
  } catch {
    /* Only matters for sync. */
  }
  window.dispatchEvent(new Event("aftermove-history"));
}
