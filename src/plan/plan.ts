/* Free and Pro plans. Pro is unlocked with a code on the server; the result is
   cached here so limits work offline. Free limits are counted per day on this
   device. */
import { useSyncExternalStore } from "react";
import { localDay } from "../stats/model";

export const FREE_REVIEWS_PER_DAY = 1;
export const FREE_PUZZLES_PER_DAY = 10;
export const FREE_RUSH_PER_DAY = 1;
export const PRO_PRICE = "49 kr";
export const LIFETIME_PRICE = "200 kr";

export type PlanState = {
  plan: "free" | "pro";
  until: string | null;
  signedIn: boolean;
};
type Usage = { day: string; reviews: string[]; puzzles: number; rush: number };

const PLAN_KEY = "aftermove.plan.v1",
  USAGE_KEY = "aftermove.usage.v1",
  EVENT = "aftermove-plan";
const listeners = new Set<() => void>();
const emit = () => {
  cached = undefined;
  listeners.forEach((fn) => fn());
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
};

function read<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Limits still apply for this visit. */
  }
}

let cached: PlanState | undefined;
export function getPlan(): PlanState {
  if (cached) return cached;
  const p = read<PlanState>(PLAN_KEY);
  const expired = p?.plan === "pro" && p.until !== null && Date.parse(p.until) <= Date.now();
  cached =
    p && !expired
      ? p
      : { plan: "free", until: null, signedIn: p?.signedIn ?? false };
  return cached;
}
export const isPro = () => getPlan().plan === "pro";

function token(): string | undefined {
  try {
    return (JSON.parse(localStorage.getItem("aftermove.online.v1") || "{}") as { token?: string }).token;
  } catch {
    return undefined;
  }
}
const headers = (): Record<string, string> => {
  const t = token();
  return t ? { Authorization: `Bearer ${t}` } : {};
};

/** Ask the server which plan this account has. Keeps the cached plan offline. */
export async function refreshPlan(): Promise<PlanState> {
  try {
    const res = await fetch("/api/plan", { headers: headers() });
    if (!res.ok) return getPlan();
    const next = (await res.json()) as PlanState;
    write(PLAN_KEY, next);
    emit();
    return next;
  } catch {
    return getPlan();
  }
}

export async function redeemCode(code: string): Promise<{ ok: true; plan: PlanState } | { ok: false; error: string }> {
  if (!token()) return { ok: false, error: "Create an account on the Online page first, then come back." };
  try {
    const res = await fetch("/api/plan/redeem", {
      method: "POST",
      headers: { ...headers(), "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const body = (await res.json()) as PlanState & { error?: string };
    if (!res.ok || body.error) return { ok: false, error: body.error || "Something went wrong. Try again." };
    write(PLAN_KEY, body);
    emit();
    return { ok: true, plan: body };
  } catch {
    return { ok: false, error: "Can't reach the server. Check your connection." };
  }
}

/* ——— daily free limits ——— */
function usage(): Usage {
  const today = localDay(new Date());
  const u = read<Usage>(USAGE_KEY);
  return u?.day === today ? u : { day: today, reviews: [], puzzles: 0, rush: 0 };
}

/** Can this game be reviewed now? Re-opening a game already counted today is free. */
export function canReview(gameId?: string) {
  if (isPro()) return true;
  const u = usage();
  return (!!gameId && u.reviews.includes(gameId)) || u.reviews.length < FREE_REVIEWS_PER_DAY;
}
/** Count a full review. Returns false (and counts nothing) when over the limit. */
export function spendReview(gameId: string) {
  if (isPro()) return true;
  const u = usage();
  if (u.reviews.includes(gameId)) return true;
  if (u.reviews.length >= FREE_REVIEWS_PER_DAY) return false;
  write(USAGE_KEY, { ...u, reviews: [...u.reviews, gameId] });
  emit();
  return true;
}
export function puzzlesLeft() {
  return isPro() ? Infinity : Math.max(0, FREE_PUZZLES_PER_DAY - usage().puzzles);
}
export function countPuzzle() {
  if (isPro()) return;
  const u = usage();
  write(USAGE_KEY, { ...u, puzzles: u.puzzles + 1 });
  emit();
}
export function rushLeft() {
  return isPro() ? Infinity : Math.max(0, FREE_RUSH_PER_DAY - usage().rush);
}
export function countRush() {
  if (isPro()) return;
  const u = usage();
  write(USAGE_KEY, { ...u, rush: u.rush + 1 });
  emit();
}
export function reviewsLeft() {
  return isPro() ? Infinity : Math.max(0, FREE_REVIEWS_PER_DAY - usage().reviews.length);
}

/* ——— React ——— */
let version = 0;
const subscribe = (fn: () => void) => {
  const bump = () => {
    version++;
    fn();
  };
  listeners.add(bump);
  const onStorage = (e: StorageEvent) => {
    if (e.key === PLAN_KEY || e.key === USAGE_KEY) {
      cached = undefined;
      bump();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(bump);
    window.removeEventListener("storage", onStorage);
  };
};
/** Re-renders when the plan or today's usage changes. */
export function usePlan() {
  useSyncExternalStore(subscribe, () => version);
  return getPlan();
}
