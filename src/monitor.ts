/* Crash reports: uncaught errors go to our own server log (/api/errors),
   nowhere else. No personal data: just the message, where it happened,
   the page and the browser. A few per visit at most, duplicates skipped. */
const seen = new Set<string>();
let sent = 0;

export function reportError(error: unknown, where = "") {
  if (import.meta.env.DEV || typeof fetch === "undefined") return;
  const e = error as { message?: string; stack?: string; name?: string };
  const message = String(e?.message ?? error ?? "Unknown error");
  // Cancelled searches and the like are normal, not crashes.
  if (e?.name === "AbortError" || /ResizeObserver loop/.test(message)) return;
  const at = where || String(e?.stack ?? "").split("\n").slice(1, 3).join(" ").trim();
  const key = message + at;
  if (seen.has(key) || sent >= 8) return;
  seen.add(key);
  sent++;
  void fetch(`${import.meta.env.BASE_URL}api/errors`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    keepalive: true,
    body: JSON.stringify({
      message: message.slice(0, 300),
      where: at.slice(0, 200),
      page: location.hash.split("/").slice(0, 2).join("/") || "#/",
      agent: navigator.userAgent.slice(0, 120),
    }),
  }).catch(() => {});
}

if (typeof window !== "undefined") {
  window.addEventListener("error", (e) => reportError(e.error ?? e.message, e.filename ? `${e.filename}:${e.lineno}` : ""));
  window.addEventListener("unhandledrejection", (e) => reportError(e.reason));
}
