import { describe, it, expect, vi, beforeEach } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import webpush from "web-push";
import { Reminders } from "./push";
import { SyncStore } from "./sync";
import { FileBlobs } from "./blobs";

const USER = "11111111-2222-3333-4444-555555555555";
const sub = { endpoint: "https://push.example/abc", keys: { p256dh: "BNc", auth: "xyz" } };

describe("streak reminders", () => {
  let dir: string, sync: SyncStore, reminders: Reminders, sent: unknown[];
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "aftermove-push-"));
    const blobs = new FileBlobs(dir);
    sync = new SyncStore(blobs);
    reminders = new Reminders(blobs, sync, "https://example.test");
    sent = [];
    vi.spyOn(webpush, "sendNotification").mockImplementation(async (_s, payload) => {
      sent.push(JSON.parse(String(payload)));
      return {} as never;
    });
  });
  it("rejects bad subscriptions and stores good ones", () => {
    expect(reminders.subscribe(USER, { subscription: { endpoint: "http://insecure" } })).toBe(false);
    expect(reminders.subscribe(USER, { subscription: sub, hour: 18, tz: -60 })).toBe(true);
    expect(reminders.status(USER)).toEqual({ on: true, hour: 18 });
  });
  it("nudges once, at the chosen local hour, only on days without activity", async () => {
    // Oslo in winter: UTC+1, so getTimezoneOffset() = -60. 18:00 local = 17:00 UTC.
    reminders.subscribe(USER, { subscription: sub, hour: 18, tz: -60 });
    const day = Date.UTC(2026, 11, 2);
    await reminders.tick(day + 16 * 3600000); // 17:00 local: too early
    expect(sent).toHaveLength(0);
    // Played yesterday and the day before: a 2-day streak at risk.
    const at = (h: number) => new Date(day + h * 3600000).toISOString();
    sync.merge(USER, {
      "aftermove.activity.v1": { v: JSON.stringify([{ type: "game", at: at(-30) }, { type: "puzzle", at: at(-10) }]), at: 1 },
    });
    await reminders.tick(day + 17 * 3600000);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ title: expect.stringMatching(/2-day streak/) });
    await reminders.tick(day + 17 * 3600000 + 600000);
    expect(sent).toHaveLength(1); // once a day
    // Next day, already active before the reminder hour: no nudge.
    sync.merge(USER, {
      "aftermove.activity.v1": { v: JSON.stringify([{ type: "game", at: at(24 + 9) }]), at: 2 },
    });
    await reminders.tick(day + 41 * 3600000);
    expect(sent).toHaveLength(1);
  });
  it("forgets a subscription the browser has cancelled", async () => {
    reminders.subscribe(USER, { subscription: sub, hour: 9, tz: 0 });
    vi.spyOn(webpush, "sendNotification").mockRejectedValue({ statusCode: 410 });
    await reminders.tick(Date.UTC(2026, 11, 2, 9));
    expect(reminders.status(USER)).toEqual({ on: false });
  });
});
