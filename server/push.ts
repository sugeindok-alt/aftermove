/* Streak reminders by Web Push. A player opts in from their profile and picks
   an hour; once a day at that local hour, if they haven't done anything yet
   that day, they get one short nudge. Nothing else is ever sent. */
import { gunzipSync } from "node:zlib";
import type { Blobs } from "./blobs";
import webpush, { type PushSubscription } from "web-push";
import type { SyncStore } from "./sync";

type Entry = { sub: PushSubscription; hour: number; tz: number; lastDay?: string };
const ACTIVITY = "aftermove.activity.v1";

export class Reminders {
  private subs: Record<string, Entry> = {};
  readonly publicKey: string;
  constructor(
    private blobs: Blobs,
    private sync: SyncStore,
    site: string,
  ) {
    let keys: { publicKey: string; privateKey: string };
    const stored = blobs.get("vapid.json");
    if (stored) keys = JSON.parse(stored);
    else {
      keys = webpush.generateVAPIDKeys();
      blobs.set("vapid.json", JSON.stringify(keys));
    }
    this.publicKey = keys.publicKey;
    webpush.setVapidDetails(site, keys.publicKey, keys.privateKey);
    try {
      this.subs = JSON.parse(blobs.get("push.json") ?? "{}");
    } catch {
      /* None yet. */
    }
  }
  private save() {
    this.blobs.set("push.json", JSON.stringify(this.subs));
  }
  subscribe(userId: string, body: unknown) {
    const b = body as { subscription?: PushSubscription; hour?: number; tz?: number };
    const sub = b?.subscription;
    if (!sub || typeof sub.endpoint !== "string" || !/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth)
      return false;
    const hour = Number.isInteger(b.hour) && b.hour! >= 0 && b.hour! <= 23 ? b.hour! : 19;
    const tz = Number.isFinite(b.tz) && Math.abs(b.tz!) <= 900 ? Math.round(b.tz!) : 0;
    this.subs[userId] = { sub, hour, tz, lastDay: this.subs[userId]?.lastDay };
    this.save();
    return true;
  }
  unsubscribe(userId: string) {
    delete this.subs[userId];
    this.save();
  }
  status(userId: string) {
    const s = this.subs[userId];
    return s ? { on: true, hour: s.hour } : { on: false };
  }
  /** The player's local date and hour, from their UTC offset (minutes, as getTimezoneOffset). */
  private local(tz: number, now: number) {
    const d = new Date(now - tz * 60000);
    return { day: d.toISOString().slice(0, 10), hour: d.getUTCHours() };
  }
  /** Days with activity, as local YYYY-MM-DD. */
  private activeDays(userId: string, tz: number) {
    const raw = this.sync.read(userId).keys[ACTIVITY]?.v;
    if (!raw) return new Set<string>();
    try {
      const text = raw.startsWith("gz:") ? gunzipSync(Buffer.from(raw.slice(3), "base64")).toString("utf8") : raw;
      const entries = JSON.parse(text) as { at: string }[];
      return new Set(entries.map((e) => this.local(tz, Date.parse(e.at)).day));
    } catch {
      return new Set<string>();
    }
  }
  async tick(now = Date.now()) {
    let changed = false;
    for (const [userId, s] of Object.entries(this.subs)) {
      const { day, hour } = this.local(s.tz, now);
      if (hour !== s.hour || s.lastDay === day) continue;
      s.lastDay = day;
      changed = true;
      const days = this.activeDays(userId, s.tz);
      if (days.has(day)) continue; // Already played or trained today.
      let streak = 0;
      for (let t = now - 86400000; days.has(this.local(s.tz, t).day); t -= 86400000) streak++;
      const payload = JSON.stringify({
        title: streak > 1 ? `Keep your ${streak}-day streak alive` : "Time for a quick puzzle",
        body:
          streak > 1
            ? "A game or three quick puzzles before midnight keeps it going."
            : "Three quick puzzles today? It takes two minutes.",
        url: "/#/puzzles",
      });
      try {
        await webpush.sendNotification(s.sub, payload, { TTL: 4 * 3600 });
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        // The browser unsubscribed: forget it.
        if (code === 404 || code === 410) delete this.subs[userId];
      }
    }
    if (changed) this.save();
  }
}
