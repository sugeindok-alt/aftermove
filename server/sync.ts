/* Cloud copy of a player's progress, so it survives cleared browsers and
   follows them to other devices. Stored as one JSON file per account:
   a set of localStorage keys, each with the time it last changed. The newest
   copy of each key wins; the browser merges list-like data before sending. */
import type { Blobs } from "./blobs";
import { isSyncedKey } from "../src/sync/keys";

export type SyncDoc = { rev: number; keys: Record<string, { v: string; at: number }> };
export const MAX_DOC_BYTES = 6 * 1024 * 1024;

export class SyncStore {
  constructor(private blobs: Blobs) {}
  private name(userId: string) {
    if (!/^[0-9a-f-]{36}$/.test(userId)) throw new Error("bad id");
    return `sync/${userId}.json`;
  }
  read(userId: string): SyncDoc {
    try {
      return (JSON.parse(this.blobs.get(this.name(userId)) ?? "null") as SyncDoc | null) ?? { rev: 0, keys: {} };
    } catch {
      return { rev: 0, keys: {} };
    }
  }
  /** Merge incoming keys (newer `at` wins). Returns the stored doc, or an error. */
  merge(userId: string, incoming: unknown): SyncDoc | { error: string } {
    if (!incoming || typeof incoming !== "object") return { error: "Bad data." };
    const doc = this.read(userId);
    let changed = false;
    for (const [k, raw] of Object.entries(incoming as Record<string, unknown>)) {
      // Only the app's own progress keys travel; never the account token.
      if (!isSyncedKey(k)) continue;
      const e = raw as { v?: unknown; at?: unknown };
      if (typeof e?.v !== "string" || typeof e.at !== "number" || !Number.isFinite(e.at)) continue;
      const current = doc.keys[k];
      if (current && current.at >= e.at) continue;
      doc.keys[k] = { v: e.v, at: Math.min(e.at, Date.now() + 60000) };
      changed = true;
    }
    if (!changed) return doc;
    doc.rev++;
    const text = JSON.stringify(doc);
    if (text.length > MAX_DOC_BYTES) return { error: "Your saved data is too large to back up." };
    this.blobs.set(this.name(userId), text);
    return doc;
  }
}
