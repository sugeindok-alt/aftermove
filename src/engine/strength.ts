import { useSyncExternalStore } from "react";

/**
 * Which Stockfish build analysis and reviews use.
 * - lite: 1.7 MB, loads instantly, small neural network.
 * - full: the real Stockfish 19 network (~95 MB, downloaded once and cached).
 * Bots always use lite: they are deliberately weakened anyway.
 */
export type EngineFlavor = "lite" | "full";
const KEY = "aftermove.engine.v1";
const listeners = new Set<() => void>();
let flavor: EngineFlavor = read();

function read(): EngineFlavor {
  try {
    return localStorage.getItem(KEY) === "full" ? "full" : "lite";
  } catch {
    return "lite";
  }
}
export const currentFlavor = () => flavor;
export function setFlavor(next: EngineFlavor) {
  flavor = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* Applies for this visit. */
  }
  listeners.forEach((l) => l());
}
export function useFlavor() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    currentFlavor,
    currentFlavor,
  );
}
export const engineFile = (f: EngineFlavor, single: boolean) =>
  `stockfish-19${f === "lite" ? "-lite" : ""}${single ? "-single" : ""}.js`;
export const FLAVOR_INFO: Record<EngineFlavor, { name: string; detail: string }> = {
  lite: { name: "Standard", detail: "Stockfish 19 Lite · 2 MB · instant" },
  full: { name: "Max", detail: "Full Stockfish 19 · 95 MB once · strongest" },
};
