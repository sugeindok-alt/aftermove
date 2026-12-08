/* Aftermove game server: WebSocket play at /ws, and (when built) the site itself.
   npm run server            → 127.0.0.1:8787 (dev; Vite proxies /ws here)
   npm run build && npm run serve → the whole site + online play on one port
   Environment: PORT, HOST (0.0.0.0 to accept outside connections), DATA_FILE,
   TRUST_PROXY=1 behind a proxy such as Fly.io, ALLOWED_ORIGINS=https://a,https://b */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import path from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import { Hub } from "./hub";
import { JsonStore } from "./store";
import { MAX_DOC_BYTES, SyncStore } from "./sync";
import { Reminders } from "./push";
import { Codes, planOf } from "./plans";
import { openBlobs } from "./blobs";

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "127.0.0.1";
const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const TRUST_PROXY = process.env.TRUST_PROXY === "1";
const MAX_SOCKETS_PER_IP = 8;
const DATA_FILE = process.env.DATA_FILE || path.join(ROOT, "server-data", "users.json");
// Files next to DATA_FILE, or Postgres when DATABASE_URL is set (Render).
const blobs = await openBlobs(path.dirname(DATA_FILE));
console.log(`Aftermove data: ${blobs.kind === "postgres" ? "Postgres database" : path.dirname(DATA_FILE)}`);
const store = new JsonStore(blobs);
const hub = new Hub(store);
const sync = new SyncStore(blobs);
const codes = new Codes(blobs);
const reminders = new Reminders(
  blobs,
  sync,
  process.env.SITE_URL || "https://aftermove-9r54.fly.dev",
);
setInterval(() => void reminders.tick().catch(() => {}), 5 * 60000).unref();
setInterval(() => hub.tick(), 250);
// Hosts stop the server with SIGTERM on every deploy: save everything first.
for (const signal of ["SIGTERM", "SIGINT"] as const)
  process.once(signal, () => {
    store.flush();
    void blobs.flush().finally(() => process.exit(0));
    setTimeout(() => process.exit(0), 8000).unref();
  });

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
  ".ico": "image/x-icon",
  ".gz": "application/gzip",
  ".txt": "text/plain; charset=utf-8",
  ".zip": "application/zip",
};
const HEADERS = {
  // Needed for multi-threaded Stockfish (SharedArrayBuffer).
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
};

/** The visitor's address; behind Fly.io the proxy tells us the real one. */
function clientIp(req: IncomingMessage) {
  if (TRUST_PROXY) {
    const fly = req.headers["fly-client-ip"];
    if (typeof fly === "string" && fly) return fly;
    const fwd = req.headers["x-forwarded-for"];
    if (typeof fwd === "string" && fwd) return fwd.split(",")[0].trim();
  }
  return req.socket.remoteAddress || "unknown";
}

/* ——— small JSON API: progress sync and client error reports ——— */
function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { ...HEADERS, "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}
function readBody(req: IncomingMessage, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error("too large"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}
const hits = new Map<string, number[]>();
/** Simple sliding-window limit per key. */
function limited(key: string, max: number, windowMs: number) {
  const now = Date.now(),
    list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(key, list);
  return list.length > max;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, list] of hits) if (!list.some((t) => now - t < 600000)) hits.delete(k);
}, 600000).unref();

async function api(req: IncomingMessage, res: ServerResponse, url: URL) {
  const ip = clientIp(req);
  if (url.pathname === "/api/errors" && req.method === "POST") {
    // Client crashes land in the server log (`fly logs`), never anywhere else.
    if (limited("err:" + ip, 20, 600000)) return json(res, 429, { ok: false });
    try {
      const body = JSON.parse(await readBody(req, 8192)) as Record<string, unknown>;
      const clip = (v: unknown, n: number) => String(v ?? "").slice(0, n).replace(/\s+/g, " ");
      console.log(
        `[client-error] ${clip(body.message, 300)} | at ${clip(body.where, 200)} | page ${clip(body.page, 80)} | ${clip(body.agent, 120)}`,
      );
    } catch {
      /* Ignore malformed reports. */
    }
    return json(res, 200, { ok: true });
  }
  if (url.pathname === "/api/push/key") return json(res, 200, { key: reminders.publicKey });
  const auth = req.headers.authorization ?? "",
    token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const user = token.length === 64 ? store.byToken(token) : undefined;
  if (url.pathname.startsWith("/api/push/")) {
    if (!user) return json(res, 401, { error: "Sign in first." });
    if (limited("push:" + user.id, 20, 600000)) return json(res, 429, { error: "Slow down." });
    if (url.pathname === "/api/push/status") return json(res, 200, reminders.status(user.id));
    if (req.method !== "POST") return json(res, 405, { error: "POST only" });
    if (url.pathname === "/api/push/subscribe") {
      let body: unknown;
      try {
        body = JSON.parse(await readBody(req, 4096));
      } catch {
        return json(res, 400, { error: "Bad data." });
      }
      return reminders.subscribe(user.id, body) ? json(res, 200, { ok: true }) : json(res, 400, { error: "Bad subscription." });
    }
    if (url.pathname === "/api/push/unsubscribe") {
      reminders.unsubscribe(user.id);
      return json(res, 200, { ok: true });
    }
  }
  if (url.pathname === "/api/plan") {
    if (!user) return json(res, 200, { plan: "free", until: null, signedIn: false });
    return json(res, 200, { ...planOf(user), signedIn: true });
  }
  if (url.pathname === "/api/plan/redeem" && req.method === "POST") {
    // Codes are short: limit guesses per address and per account.
    if (limited("redeem:" + ip, 8, 600000)) return json(res, 429, { error: "Too many tries. Wait 10 minutes." });
    if (!user) return json(res, 401, { error: "Create an account on the Online page first." });
    if (limited("redeem-user:" + user.id, 8, 600000))
      return json(res, 429, { error: "Too many tries. Wait 10 minutes." });
    let code = "";
    try {
      code = String((JSON.parse(await readBody(req, 512)) as { code?: unknown }).code ?? "");
    } catch {
      return json(res, 400, { error: "Bad data." });
    }
    await codes.refresh();
    const result = codes.redeem(user, code);
    if ("error" in result) return json(res, 400, result);
    store.save();
    console.log(`[plan] ${user.name} unlocked Pro until ${result.until ?? "forever"}`);
    return json(res, 200, { ...result, signedIn: true });
  }
  if (url.pathname === "/api/sync") {
    if (!user) return json(res, 401, { error: "Sign in to sync." });
    if (limited("sync:" + user.id, 40, 60000)) return json(res, 429, { error: "Slow down." });
    if (req.method === "GET") return json(res, 200, sync.read(user.id));
    if (req.method === "PUT") {
      let body: unknown;
      try {
        body = JSON.parse(await readBody(req, MAX_DOC_BYTES));
      } catch {
        return json(res, 413, { error: "Too much data to back up." });
      }
      const result = sync.merge(user.id, (body as { keys?: unknown })?.keys);
      return "error" in result ? json(res, 413, result) : json(res, 200, result);
    }
  }
  json(res, 404, { error: "Not found" });
}

/* Text files are sent gzipped: the app's JS and the engine's WASM shrink 3–4×. */
const COMPRESSIBLE = new Set([".html", ".js", ".mjs", ".css", ".json", ".svg", ".webmanifest", ".txt", ".wasm"]);
const gzipped = new Map<string, { mtime: number; data: Buffer }>();
function compressed(file: string, mtime: number) {
  const hit = gzipped.get(file);
  if (hit && hit.mtime === mtime) return hit.data;
  const data = gzipSync(readFileSync(file), { level: 9 });
  gzipped.set(file, { mtime, data });
  return data;
}

const http = createServer((req, res) => {
  const url = new URL(req.url || "/", "http://x");
  if (url.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    return res.end("ok");
  }
  if (url.pathname.startsWith("/api/")) {
    api(req, res, url).catch(() => {
      if (!res.headersSent) json(res, 500, { error: "Server error" });
    });
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    return res.end();
  }
  if (url.pathname === "/sw.js") {
    // The service worker must never be cached, or updates would get stuck.
    res.setHeader("Cache-Control", "no-cache");
  }
  if (!existsSync(DIST)) {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Aftermove game server is running. Open the site through Vite (npm run dev).");
  }
  // Static files from dist/, falling back to index.html for the app.
  let file: string;
  try {
    file = path.normalize(path.join(DIST, decodeURIComponent(url.pathname)));
  } catch {
    res.writeHead(400);
    return res.end();
  }
  if (!file.startsWith(DIST + path.sep) && file !== DIST) {
    res.writeHead(403);
    return res.end();
  }
  if (!existsSync(file) || statSync(file).isDirectory()) file = path.join(DIST, "index.html");
  const ext = path.extname(file),
    stat = statSync(file),
    size = stat.size;
  const immutable =
    file.includes(`${path.sep}engine${path.sep}`) || file.includes(`${path.sep}assets${path.sep}`);
  const gzipOk = /\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""));
  // Skip tiny files and the ~95 MB Max engine (streamed as-is below).
  if (gzipOk && COMPRESSIBLE.has(ext) && size > 1024 && size < 30 * 1024 * 1024) {
    const data = compressed(file, stat.mtimeMs);
    res.writeHead(200, {
      ...HEADERS,
      "Content-Type": TYPES[ext] || "application/octet-stream",
      "Content-Encoding": "gzip",
      "Content-Length": data.length,
      Vary: "Accept-Encoding",
      "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-cache",
    });
    return res.end(req.method === "HEAD" ? undefined : data);
  }
  res.writeHead(200, {
    ...HEADERS,
    "Content-Type": TYPES[ext] || "application/octet-stream",
    "Content-Length": size,
    "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-cache",
  });
  if (req.method === "HEAD") return res.end();
  // Streamed: the Max engine is ~95 MB and must not be read into memory.
  createReadStream(file).on("error", () => res.destroy()).pipe(res);
});

/** Only pages served by this server (or a local dev server) may connect. */
function allowedOrigin(origin: string | undefined, host: string | undefined) {
  if (!origin) return true;
  try {
    const o = new URL(origin);
    if (o.host === host) return true;
    if (["127.0.0.1", "localhost", "[::1]"].includes(o.hostname)) return true;
    return (process.env.ALLOWED_ORIGINS || "").split(",").includes(o.origin);
  } catch {
    return false;
  }
}

const perIp = new Map<string, number>();
const wss = new WebSocketServer({
  server: http,
  path: "/ws",
  maxPayload: 4096,
  verifyClient: ({ origin, req }: { origin: string; req: IncomingMessage }) =>
    allowedOrigin(origin, req.headers.host) && (perIp.get(clientIp(req)) ?? 0) < MAX_SOCKETS_PER_IP,
});
wss.on("connection", (socket: WebSocket, req: IncomingMessage) => {
  const ip = clientIp(req);
  perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
  const session = hub.connect((m) => {
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(m));
  }, ip);
  let alive = true;
  socket.on("pong", () => (alive = true));
  const beat = setInterval(() => {
    if (!alive) return socket.terminate();
    alive = false;
    socket.ping();
  }, 20000);
  socket.on("message", (data) => {
    try {
      hub.handle(session, JSON.parse(String(data)));
    } catch {
      /* Ignore malformed messages. */
    }
  });
  socket.on("close", () => {
    clearInterval(beat);
    const left = (perIp.get(ip) ?? 1) - 1;
    if (left > 0) perIp.set(ip, left);
    else perIp.delete(ip);
    hub.disconnect(session);
  });
});

http.listen(PORT, HOST, () => {
  console.log(`Aftermove game server on http://${HOST}:${PORT} (WebSocket /ws)`);
});
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => {
    store.flush();
    process.exit(0);
  });
