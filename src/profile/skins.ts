/* Dog skins: cosmetic accessories unlocked through achievements. */
import { useSyncExternalStore } from "react";

export type SkinId =
  | "none"
  | "bandana"
  | "bowtie"
  | "party"
  | "sunglasses"
  | "headphones"
  | "chesscap"
  | "crown"
  | "medal"
  | "scarf";
export type Skin = {
  id: SkinId;
  name: string;
  /** Achievement id that unlocks it ("" = always available). */
  unlock: string;
  hint: string;
};
export const SKINS: Skin[] = [
  { id: "none", name: "Just a dog", unlock: "", hint: "Always available" },
  { id: "bandana", name: "Bandana", unlock: "first-game", hint: "Finish your first game" },
  { id: "bowtie", name: "Bow tie", unlock: "puzzles-10", hint: "Solve 10 puzzles" },
  { id: "party", name: "Party hat", unlock: "first-win", hint: "Win a game" },
  { id: "sunglasses", name: "Sunglasses", unlock: "first-brilliant", hint: "Play a brilliant move" },
  { id: "headphones", name: "Headphones", unlock: "streak-3", hint: "Reach a 3-day streak" },
  { id: "chesscap", name: "Knight cap", unlock: "endgame-all", hint: "Solve every endgame drill" },
  { id: "crown", name: "Crown", unlock: "streak-10", hint: "Reach a 10-day streak" },
  { id: "medal", name: "Gold medal", unlock: "career-champion", hint: "Become Career champion" },
  { id: "scarf", name: "World scarf", unlock: "online-win", hint: "Win an online game" },
];

const KEY = "aftermove.dog-skin.v1";
const listeners = new Set<() => void>();
let current: SkinId = (() => {
  try {
    const v = localStorage.getItem(KEY) as SkinId | null;
    return v && SKINS.some((s) => s.id === v) ? v : "none";
  } catch {
    return "none";
  }
})();
export const currentSkin = () => current;
export function setSkin(id: SkinId) {
  current = id;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* Applies for this visit. */
  }
  listeners.forEach((fn) => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
/** Every dog avatar follows the equipped skin live. */
export const useSkin = () => useSyncExternalStore(subscribe, currentSkin, currentSkin);
