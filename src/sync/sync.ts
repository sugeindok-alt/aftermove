/* Keeps this browser's progress in step with the account's cloud copy.
   Runs shortly after start-up, every minute while open, when the tab is
   hidden, and soon after a game is saved. Big values travel gzipped. */
import { useSyncExternalStore } from "react";
import { DELETED_GAMES, isSyncedKey } from "./keys";
import { MERGERS } from "./merge";

const META = "aftermove.sync.v1";
type Meta = {
  /** Fingerprint and change time of each key as of the last sync. */
  known: Record<string, { h: number; at: number }>;
  last?: number;
};
type Remote = { rev: number; keys: Record<string, { v: string; at: number }> };

export type SyncStatus = { state: "off" | "syncing" | "ok" | "error"; at?: number; message?: string };
let status: SyncStatus = { state: "off" };
const listeners = new Set<() => void>();
function setStatus(s: SyncStatus) {
  status = s;
  listeners.forEach((l) => l());
}
export const useSyncStatus = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
    () => status,
  );

function token(): string | undefined {
  try {
    return JSON.parse(localStorage.getItem("aftermove.online.v1") || "{}").token;
  } catch {
    return undefined;
  }
}
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) ^ s.length;
}
function loadMeta(): Meta {
  try {
    return { known: {}, ...JSON.parse(localStorage.getItem(META) || "{}") };
  } catch {
    return { known: {} };
  }
}
function localKeys() {
  const out: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && isSyncedKey(k)) out.push(k);
  }
  return out;
}

/* Values over 2 KB are gzipped and base64'd ("gz:" prefix). */
async function pack(v: string) {
  if (v.length < 2048 || typeof CompressionStream === "undefined") return v;
  const stream = new Blob([v]).stream().pipeThrough(new CompressionStream("gzip"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return "gz:" + btoa(bin);
}
async function unpack(v: string) {
  if (!v.startsWith("gz:")) return v;
  const bin = atob(v.slice(3)),
    bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

let running: Promise<boolean> | undefined;
/** Sync now. Resolves true when local data changed. */
export function syncNow(): Promise<boolean> {
  return (running ??= run().finally(() => (running = undefined)));
}
async function run(): Promise<boolean> {
  const t = token();
  if (!t) {
    setStatus({ state: "off" });
    return false;
  }
  setStatus({ ...status, state: "syncing" });
  try {
    const meta = loadMeta(),
      now = Date.now(),
      firstTime = !meta.last;
    // Note what changed here since last time. On a device's first sync its
    // defaults count as old, so the account's saved choices win.
    for (const k of localKeys()) {
      const h = hash(localStorage.getItem(k) ?? "");
      if (meta.known[k]?.h !== h) meta.known[k] = { h, at: firstTime ? 0 : now };
    }
    const res = await fetch(`${import.meta.env.BASE_URL}api/sync`, {
      headers: { Authorization: `Bearer ${t}` },
    });
    if (!res.ok) throw new Error(res.status === 401 ? "Sign in again to sync." : "Sync is unavailable right now.");
    const remote = (await res.json()) as Remote;
    const list = (s: string | null) => {
      try {
        return JSON.parse(s || "[]") as string[];
      } catch {
        return [];
      }
    };
    // Deleted on either device stays deleted.
    const deleted = [
      ...list(await unpack(remote.keys[DELETED_GAMES]?.v ?? "")),
      ...list(localStorage.getItem(DELETED_GAMES)),
    ];
    const push: Record<string, { v: string; at: number }> = {};
    let changed = false;
    const write = (k: string, v: string, at: number) => {
      localStorage.setItem(k, v);
      meta.known[k] = { h: hash(v), at };
      changed = true;
    };
    for (const [k, r] of Object.entries(remote.keys)) {
      if (!isSyncedKey(k)) continue;
      const value = await unpack(r.v),
        local = localStorage.getItem(k),
        known = meta.known[k];
      if (local === null || !known) {
        write(k, value, r.at);
        continue;
      }
      if (hash(value) === known.h) {
        known.at = Math.max(known.at, r.at);
        continue;
      }
      const merge = MERGERS[k];
      if (merge) {
        const merged = merge(local, value, deleted);
        if (merged !== local) write(k, merged, now);
        else meta.known[k] = { h: hash(merged), at: now };
        if (merged !== value) push[k] = { v: merged, at: now };
      } else if (r.at > known.at) write(k, value, r.at);
      else push[k] = { v: local, at: known.at || now };
    }
    for (const k of localKeys())
      if (!remote.keys[k] && !push[k]) push[k] = { v: localStorage.getItem(k)!, at: meta.known[k]?.at || now };
    if (Object.keys(push).length) {
      const keys: Record<string, { v: string; at: number }> = {};
      for (const [k, e] of Object.entries(push)) keys[k] = { v: await pack(e.v), at: e.at };
      const put = await fetch(`${import.meta.env.BASE_URL}api/sync`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
        body: JSON.stringify({ keys }),
      });
      if (!put.ok) {
        const body = (await put.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || "Backup failed.");
      }
    }
    meta.last = Date.now();
    localStorage.setItem(META, JSON.stringify(meta));
    if (changed)
      for (const e of ["aftermove-history", "aftermove-puzzles", "aftermove-activity", "aftermove-synced"])
        window.dispatchEvent(new Event(e));
    setStatus({ state: "ok", at: Date.now() });
    return changed;
  } catch (e) {
    setStatus({ state: "error", at: Date.now(), message: (e as Error).message });
    return false;
  }
}

let soon: ReturnType<typeof setTimeout> | undefined;
/** Sync a few seconds from now, coalescing bursts of changes. */
export function syncSoon(ms = 4000) {
  clearTimeout(soon);
  soon = setTimeout(() => void syncNow(), ms);
}
if (typeof window !== "undefined") {
  setTimeout(() => void syncNow(), 2500);
  setInterval(() => {
    if (document.visibilityState === "visible") void syncNow();
  }, 60000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void syncNow();
  });
  for (const e of ["aftermove-history", "aftermove-puzzles", "aftermove-activity"])
    window.addEventListener(e, () => {
      if (status.state !== "syncing") syncSoon();
    });
}
