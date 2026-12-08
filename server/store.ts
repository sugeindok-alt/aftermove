/* Player accounts: a name, a rating and friends. Each browser gets a random
   secret token (only its SHA-256 hash is stored); a password (scrypt hash)
   lets the player log in on any device. */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Blobs } from "./blobs";

export type User = {
  id: string;
  name: string;
  tokenHash: string;
  rating: number;
  games: number;
  friends: string[];
  /** Friend requests this user received / sent (user ids). */
  incoming: string[];
  outgoing: string[];
  created: string;
  /** Tokens of other devices signed in with a link code (hashes). */
  deviceHashes?: string[];
  /** Rating at the start of the current week, for the weekly leaderboard. */
  week?: { start: string; rating: number };
  /** scrypt hash (see password.ts); accounts from before passwords have none. */
  passwordHash?: string;
  /** Aftermove Pro, unlocked with a code. until null = lifetime. */
  pro?: { until: string | null; since: string };
};
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const newToken = () => randomBytes(32).toString("hex");

export interface Store {
  all(): User[];
  get(id: string): User | undefined;
  byName(name: string): User | undefined;
  byToken(token: string): User | undefined;
  create(name: string): { user: User; token: string };
  /** A fresh token for another device of the same account. */
  addDevice(user: User): string;
  save(): void;
}

/** In-memory store (tests) that can persist to a blob store (users.json). */
export class JsonStore implements Store {
  private users = new Map<string, User>();
  private timer?: ReturnType<typeof setTimeout>;
  constructor(private blobs?: Blobs) {
    const raw = blobs?.get("users.json");
    if (!raw) return; // First run.
    try {
      const data = JSON.parse(raw) as { users: User[] };
      for (const u of data.users) this.users.set(u.id, u);
    } catch {
      console.error("[store] users.json is unreadable; starting empty without overwriting it");
      this.blobs = undefined;
    }
  }
  all() {
    return [...this.users.values()];
  }
  get(id: string) {
    return this.users.get(id);
  }
  byName(name: string) {
    const n = name.toLowerCase();
    return this.all().find((u) => u.name.toLowerCase() === n);
  }
  byToken(token: string) {
    const h = hashToken(token);
    return this.all().find((u) => u.tokenHash === h || u.deviceHashes?.includes(h));
  }
  addDevice(user: User) {
    const token = newToken();
    // Keep the most recent devices only.
    user.deviceHashes = [...(user.deviceHashes ?? []), hashToken(token)].slice(-10);
    this.save();
    return token;
  }
  create(name: string) {
    const token = newToken();
    const user: User = {
      id: randomUUID(),
      name,
      tokenHash: hashToken(token),
      rating: 1200,
      games: 0,
      friends: [],
      incoming: [],
      outgoing: [],
      created: new Date().toISOString(),
    };
    this.users.set(user.id, user);
    this.save();
    return { user, token };
  }
  /** Debounced atomic write. */
  save() {
    if (!this.blobs) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 300);
  }
  flush() {
    if (!this.blobs) return;
    clearTimeout(this.timer);
    this.blobs.set("users.json", JSON.stringify({ users: this.all() }, null, 1));
  }
}
