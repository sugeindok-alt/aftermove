/* Where the server keeps its data: named JSON documents ("users.json",
   "sync/<id>.json", ...). On a PC or a server with a disk they are plain files.
   On hosts without a lasting disk (Render's free plan) set DATABASE_URL and
   they live in one Postgres table instead. Reads are synchronous from memory;
   database writes are batched and sent in the background. */
import { mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";

export interface Blobs {
  readonly kind: "files" | "memory" | "postgres";
  get(name: string): string | undefined;
  set(name: string, data: string): void;
  /** Re-read one document that another process may have changed (no-op for files). */
  refresh(name: string): Promise<void>;
  /** Wait until every write has been stored. */
  flush(): Promise<void>;
}

const SAFE = /^[a-z0-9._-]+(\/[a-z0-9._-]+)?$/i;
function check(name: string) {
  if (!SAFE.test(name) || name.includes("..")) throw new Error("bad blob name");
  return name;
}

export class FileBlobs implements Blobs {
  readonly kind = "files";
  constructor(private dir: string) {}
  private file(name: string) {
    return path.join(this.dir, check(name));
  }
  get(name: string) {
    try {
      return readFileSync(this.file(name), "utf8");
    } catch {
      return undefined;
    }
  }
  set(name: string, data: string) {
    const f = this.file(name);
    mkdirSync(path.dirname(f), { recursive: true });
    const tmp = f + ".tmp";
    writeFileSync(tmp, data);
    renameSync(tmp, f);
  }
  async refresh() {}
  async flush() {}
}

/** For tests: nothing leaves memory. */
export class MemoryBlobs implements Blobs {
  readonly kind = "memory";
  data = new Map<string, string>();
  get(name: string) {
    return this.data.get(check(name));
  }
  set(name: string, data: string) {
    this.data.set(check(name), data);
  }
  async refresh() {}
  async flush() {}
}

const TABLE = "aftermove_blobs";

export class PgBlobs implements Blobs {
  readonly kind = "postgres";
  private data = new Map<string, string>();
  private dirty = new Set<string>();
  private timer?: ReturnType<typeof setTimeout>;
  private writing: Promise<void> = Promise.resolve();
  private constructor(private pool: pg.Pool) {}

  /**
   * A free Neon database sleeps when idle and can take a while to wake up, so
   * the first tries may fail. Keep trying for a couple of minutes.
   */
  static async open(url: string, Pool: typeof pg.Pool = pg.Pool, tries = 6, waitMs = 5000): Promise<PgBlobs> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await PgBlobs.openOnce(url, Pool);
      } catch (e) {
        if (attempt >= tries) throw e;
        console.log(`[db] connect failed (${(e as Error).message}), retrying ${attempt}/${tries - 1}...`);
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }
  }

  private static async openOnce(url: string, Pool: typeof pg.Pool): Promise<PgBlobs> {
    try {
      return await PgBlobs.openWith(url, Pool);
    } catch (e) {
      // Some home networks block Postgres's port 5432. Neon also answers over
      // a WebSocket on port 443, which gets through.
      if (Pool !== pg.Pool || !/neon\.tech/.test(url)) throw e;
      console.log("[db] port 5432 blocked, using Neon over port 443");
      const neon = await import("@neondatabase/serverless");
      const { default: ws } = await import("ws");
      neon.neonConfig.webSocketConstructor = ws;
      return PgBlobs.openWith(url, neon.Pool as unknown as typeof pg.Pool);
    }
  }

  private static async openWith(url: string, Pool: typeof pg.Pool) {
    const pool = new Pool({ connectionString: url, max: 3, idleTimeoutMillis: 30000, connectionTimeoutMillis: 20000 });
    // A dropped idle connection must not crash the server.
    pool.on("error", (e) => console.error("[db] idle connection error:", e.message));
    try {
      await pool.query("select 1");
    } catch (e) {
      void pool.end().catch(() => {});
      throw e;
    }
    await pool.query(
      `create table if not exists ${TABLE} (name text primary key, data text not null, updated timestamptz not null default now())`,
    );
    const blobs = new PgBlobs(pool);
    const rows = await pool.query<{ name: string; data: string }>(`select name, data from ${TABLE}`);
    for (const r of rows.rows) blobs.data.set(r.name, r.data);
    return blobs;
  }
  get(name: string) {
    return this.data.get(check(name));
  }
  set(name: string, data: string) {
    this.data.set(check(name), data);
    this.dirty.add(name);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), 500);
  }
  async refresh(name: string) {
    await this.writing;
    if (this.dirty.has(name)) return; // Our own newer copy is about to be written.
    const r = await this.pool.query<{ data: string }>(`select data from ${TABLE} where name = $1`, [check(name)]);
    if (r.rows[0]) this.data.set(name, r.rows[0].data);
  }
  flush() {
    clearTimeout(this.timer);
    this.writing = this.writing.then(async () => {
      const names = [...this.dirty];
      this.dirty.clear();
      for (const name of names) {
        try {
          await this.pool.query(
            `insert into ${TABLE} (name, data, updated) values ($1, $2, now())
             on conflict (name) do update set data = excluded.data, updated = now()`,
            [name, this.data.get(name) ?? ""],
          );
        } catch (e) {
          // Keep it for the next try rather than losing it.
          this.dirty.add(name);
          console.error("[db] write failed:", (e as Error).message);
        }
      }
      if (this.dirty.size) this.timer = setTimeout(() => void this.flush(), 5000);
    });
    return this.writing;
  }
  async close() {
    await this.flush();
    await this.pool.end();
  }
}

/** Postgres when DATABASE_URL is set, otherwise files in `dir`. */
export async function openBlobs(dir: string, url = process.env.DATABASE_URL): Promise<Blobs> {
  if (!url) return new FileBlobs(dir);
  return PgBlobs.open(url);
}

/** Every data file under `dir`, as blob names (for copying a PC's data into the database). */
export function listDataFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (sub: string) => {
    for (const entry of readdirSync(path.join(dir, sub))) {
      const rel = sub ? `${sub}/${entry}` : entry;
      if (statSync(path.join(dir, rel)).isDirectory()) {
        if (!sub) walk(rel);
      } else if (entry.endsWith(".json") && SAFE.test(rel)) out.push(rel);
    }
  };
  try {
    walk("");
  } catch {
    /* No data yet. */
  }
  return out;
}
