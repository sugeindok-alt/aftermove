import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { Codes, normalizeCode, planOf } from "./plans";
import { JsonStore } from "./store";
import { FileBlobs, MemoryBlobs } from "./blobs";

const fresh = () => new Codes(new FileBlobs(mkdtempSync(path.join(tmpdir(), "codes-"))));
const DAY = 86400000;

describe("Pro codes", () => {
  it("normalizes what people type", () => {
    expect(normalizeCode("pro-abcd-efgh")).toBe("PRO-ABCD-EFGH");
    expect(normalizeCode(" abcd efgh ")).toBe("PRO-ABCD-EFGH");
    expect(normalizeCode("PROABCDEFGH")).toBe("PRO-ABCD-EFGH");
    expect(normalizeCode("abc")).toBe("");
  });

  it("gives Pro for the code's days, once per code", () => {
    const codes = fresh(),
      store = new JsonStore();
    const a = store.create("Ann").user,
      b = store.create("Bo").user;
    const code = codes.create(30);
    const now = Date.UTC(2026, 0, 1);
    expect(planOf(a, now).plan).toBe("free");
    const result = codes.redeem(a, code.toLowerCase(), now);
    expect(result).toEqual({ plan: "pro", until: new Date(now + 30 * DAY).toISOString() });
    expect(codes.redeem(a, code, now)).toEqual({ error: "You've already used this code." });
    expect(codes.redeem(b, code, now)).toEqual({ error: "This code has already been used." });
    expect(planOf(a, now + 31 * DAY).plan).toBe("free");
  });

  it("extends an active Pro period and supports lifetime codes", () => {
    const codes = fresh(),
      user = new JsonStore().create("Cy").user,
      now = Date.UTC(2026, 0, 1);
    codes.redeem(user, codes.create(10), now);
    const r = codes.redeem(user, codes.create(10), now + DAY);
    expect(r).toEqual({ plan: "pro", until: new Date(now + 20 * DAY).toISOString() });
    expect(codes.redeem(user, codes.create(null), now)).toEqual({ plan: "pro", until: null });
    expect(planOf(user, now + 9999 * DAY).plan).toBe("pro");
    expect(codes.redeem(user, codes.create(5), now)).toEqual({ error: "You already have lifetime Pro." });
  });

  it("persists accounts and codes through the blob store", () => {
    const blobs = new MemoryBlobs();
    const store = new JsonStore(blobs);
    const { user } = store.create("Persisted");
    const codes = new Codes(blobs);
    codes.redeem(user, codes.create(null));
    store.flush();
    const again = new JsonStore(blobs).byName("persisted");
    expect(again && planOf(again)).toEqual({ plan: "pro", until: null });
    expect(Object.values(new Codes(blobs).read())[0].usedBy).toEqual([user.id]);
  });

  it("rejects unknown codes", () => {
    const user = new JsonStore().create("Di").user;
    expect(fresh().redeem(user, "PRO-AAAA-BBBB")).toHaveProperty("error");
  });
});
