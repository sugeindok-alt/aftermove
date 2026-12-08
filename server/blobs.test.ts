import { describe, expect, it } from "vitest";
import { newDb } from "pg-mem";
import type pg from "pg";
import { PgBlobs } from "./blobs";
import { JsonStore } from "./store";
import { Codes, planOf } from "./plans";

function fakePostgres() {
  // pg-mem flags harmless unread parts of "create table if not exists".
  const db = newDb({ noAstCoverageCheck: true });
  const { Pool } = db.adapters.createPg() as { Pool: typeof pg.Pool };
  return Pool;
}

describe("Postgres storage", () => {
  it("keeps accounts and codes across restarts", async () => {
    const Pool = fakePostgres();
    const first = await PgBlobs.open("postgres://test", Pool);
    const store = new JsonStore(first);
    const { user } = store.create("Render");
    const codes = new Codes(first);
    codes.redeem(user, codes.create(null));
    store.flush();
    await first.flush();

    // A new server process (Render woke up): everything comes back.
    const second = await PgBlobs.open("postgres://test", Pool);
    const again = new JsonStore(second).byName("render");
    expect(again && planOf(again)).toEqual({ plan: "pro", until: null });

    // A code made by another process shows up after refresh().
    const script = await PgBlobs.open("postgres://test", Pool);
    const made = new Codes(script).create(30);
    await script.flush();
    const serverCodes = new Codes(second);
    expect(serverCodes.read()[made]).toBeUndefined();
    await serverCodes.refresh();
    expect(serverCodes.read()[made]?.days).toBe(30);
  });

  it("keeps trying while a sleeping database wakes up", async () => {
    const Real = fakePostgres();
    let calls = 0;
    class Waking extends Real {
      query(...args: unknown[]) {
        if (calls++ < 2) return Promise.reject(new Error("endpoint is waking up")) as never;
        return (super.query as (...a: unknown[]) => never)(...args);
      }
    }
    const blobs = await PgBlobs.open("postgres://test", Waking as unknown as typeof pg.Pool, 5, 1);
    blobs.set("a", "1");
    expect(blobs.get("a")).toBe("1");
    await expect(
      PgBlobs.open("postgres://test", class extends Real {
        query() { return Promise.reject(new Error("down")) as never; }
      } as unknown as typeof pg.Pool, 2, 1),
    ).rejects.toThrow("down");
  });

  it("refuses unsafe names", async () => {
    const blobs = await PgBlobs.open("postgres://test", fakePostgres());
    expect(() => blobs.set("../etc/passwd", "x")).toThrow();
  });
});
