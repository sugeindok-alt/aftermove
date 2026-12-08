/* Aftermove Pro: unlocked with a code the site owner hands out
   (npm run make-code). Codes live in codes.json (a file, or the database) and
   are re-read on every redemption, so codes made while the server runs work. */
import { randomInt } from "node:crypto";
import type { User } from "./store";
import type { Blobs } from "./blobs";

export type Code = {
  /** Days of Pro this code gives; null = lifetime. */
  days: number | null;
  /** How many accounts may use it. */
  maxUses: number;
  usedBy: string[];
  created: string;
  note?: string;
};
export type PlanInfo = { plan: "free" | "pro"; until: string | null };

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
export function generateCode() {
  const part = () =>
    Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `PRO-${part()}-${part()}`;
}
/** Codes are typed by people: ignore case, spaces and missing dashes. */
export function normalizeCode(raw: string) {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = s.startsWith("PRO") ? s.slice(3) : s;
  return body.length === 8 ? `PRO-${body.slice(0, 4)}-${body.slice(4)}` : "";
}

export function planOf(user: User, now = Date.now()): PlanInfo {
  const pro = user.pro;
  if (!pro) return { plan: "free", until: null };
  if (pro.until === null) return { plan: "pro", until: null };
  return Date.parse(pro.until) > now
    ? { plan: "pro", until: pro.until }
    : { plan: "free", until: null };
}

export class Codes {
  constructor(private blobs: Blobs) {}
  read(): Record<string, Code> {
    try {
      return JSON.parse(this.blobs.get("codes.json") ?? "{}") as Record<string, Code>;
    } catch {
      return {};
    }
  }
  write(codes: Record<string, Code>) {
    this.blobs.set("codes.json", JSON.stringify(codes, null, 1));
  }
  /** Codes made elsewhere (the make-code script) since the server started. */
  refresh() {
    return this.blobs.refresh("codes.json");
  }
  create(days: number | null, maxUses = 1, note?: string) {
    const codes = this.read();
    let code = generateCode();
    while (codes[code]) code = generateCode();
    codes[code] = { days, maxUses, usedBy: [], created: new Date().toISOString(), note };
    this.write(codes);
    return code;
  }
  /** Gives the user Pro. Extends an existing Pro period instead of resetting it. */
  redeem(user: User, raw: string, now = Date.now()): PlanInfo | { error: string } {
    const key = normalizeCode(raw);
    const codes = this.read(),
      code = key ? codes[key] : undefined;
    if (!code) return { error: "That code doesn't exist. Check the spelling." };
    if (code.usedBy.includes(user.id)) return { error: "You've already used this code." };
    if (code.usedBy.length >= code.maxUses) return { error: "This code has already been used." };
    const current = planOf(user, now);
    if (current.plan === "pro" && current.until === null)
      return { error: "You already have lifetime Pro." };
    code.usedBy.push(user.id);
    this.write(codes);
    if (code.days === null) user.pro = { until: null, since: new Date(now).toISOString() };
    else {
      const from = current.until ? Date.parse(current.until) : now;
      user.pro = {
        until: new Date(from + code.days * 86400000).toISOString(),
        since: user.pro?.since ?? new Date(now).toISOString(),
      };
    }
    return planOf(user, now);
  }
}
