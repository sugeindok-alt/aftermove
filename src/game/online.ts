/* Recent games from the public chess.com and Lichess APIs (no login needed).
   Only the username typed by the player is sent, and only to the site chosen. */
export type Site = "chess.com" | "lichess";
export type OnlineGame = {
  id: string;
  site: Site;
  white: { name: string; rating?: number };
  black: { name: string; rating?: number };
  result: "1-0" | "0-1" | "1/2-1/2" | "*";
  date: string;
  speed?: string;
  url?: string;
  pgn: string;
  /** Which side the searched player had. */
  userColor?: "w" | "b";
};
const USERS = "aftermove.online-users.v1";
export function savedUsers(): Partial<Record<Site, string>> {
  try {
    return JSON.parse(localStorage.getItem(USERS) || "{}");
  } catch {
    return {};
  }
}
export function rememberUser(site: Site, name: string) {
  try {
    localStorage.setItem(USERS, JSON.stringify({ ...savedUsers(), [site]: name }));
  } catch {
    /* Remembering the name is optional. */
  }
}
/** True when a PGN player name is one of the player's own online accounts. */
export function isOwnName(name?: string) {
  if (!name) return false;
  const lower = name.toLowerCase();
  return Object.values(savedUsers()).some((u) => u?.toLowerCase() === lower);
}
const cleanUser = (name: string) => name.trim().replace(/^@/, "");
export function validUser(name: string) {
  return /^[A-Za-z0-9_-]{2,30}$/.test(cleanUser(name));
}

type ChessComPlayer = { username: string; rating?: number; result: string };
type ChessComGame = {
  url?: string;
  pgn?: string;
  end_time?: number;
  time_class?: string;
  rules?: string;
  uuid?: string;
  white: ChessComPlayer;
  black: ChessComPlayer;
};
const DRAWS = ["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"];
export function chessComResult(g: ChessComGame): OnlineGame["result"] {
  if (g.white.result === "win") return "1-0";
  if (g.black.result === "win") return "0-1";
  if (DRAWS.includes(g.white.result)) return "1/2-1/2";
  return "*";
}
export function fromChessCom(games: ChessComGame[], user: string): OnlineGame[] {
  const me = user.toLowerCase();
  return games
    .filter((g) => g.pgn && (g.rules ?? "chess") === "chess")
    .map((g) => ({
      id: g.uuid || g.url || String(g.end_time),
      site: "chess.com" as const,
      white: { name: g.white.username, rating: g.white.rating },
      black: { name: g.black.username, rating: g.black.rating },
      result: chessComResult(g),
      date: new Date((g.end_time ?? 0) * 1000).toISOString(),
      speed: g.time_class,
      url: g.url,
      pgn: g.pgn!,
      userColor:
        g.white.username.toLowerCase() === me
          ? ("w" as const)
          : g.black.username.toLowerCase() === me
            ? ("b" as const)
            : undefined,
    }));
}
async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const r = await fetch(url, { signal });
  if (r.status === 404) throw new Error("No player with that username.");
  if (r.status === 429)
    throw new Error("The site is rate limiting requests. Try again in a minute.");
  if (!r.ok) throw new Error("Could not reach the site. Try again.");
  return r.json() as Promise<T>;
}
export async function fetchChessCom(
  user: string,
  signal?: AbortSignal,
  limit = 25,
): Promise<OnlineGame[]> {
  const name = cleanUser(user).toLowerCase();
  const { archives } = await getJson<{ archives: string[] }>(
    `https://api.chess.com/pub/player/${encodeURIComponent(name)}/games/archives`,
    signal,
  );
  const games: OnlineGame[] = [];
  // Newest month first; step back until there are enough games. The current
  // month's archive can briefly 404 on chess.com, so a missing month is skipped.
  for (const url of [...archives].reverse().slice(0, 4)) {
    const r = await fetch(url, { signal });
    if (r.status === 404) continue;
    if (r.status === 429)
      throw new Error("The site is rate limiting requests. Try again in a minute.");
    if (!r.ok) throw new Error("Could not reach the site. Try again.");
    const month = (await r.json()) as { games: ChessComGame[] };
    games.push(...fromChessCom(month.games, name).reverse());
    if (games.length >= limit) break;
  }
  return games.slice(0, limit);
}

type LichessGame = {
  id: string;
  createdAt: number;
  lastMoveAt?: number;
  speed?: string;
  status?: string;
  winner?: "white" | "black";
  variant?: string;
  pgn?: string;
  players: {
    white: { user?: { name: string }; rating?: number; aiLevel?: number };
    black: { user?: { name: string }; rating?: number; aiLevel?: number };
  };
};
const lichessName = (p: LichessGame["players"]["white"]) =>
  p.user?.name ?? (p.aiLevel ? `Stockfish level ${p.aiLevel}` : "Anonymous");
export function fromLichess(lines: LichessGame[], user: string): OnlineGame[] {
  const me = user.toLowerCase();
  return lines
    .filter((g) => g.pgn && (g.variant ?? "standard") === "standard")
    .map((g) => {
      const white = lichessName(g.players.white),
        black = lichessName(g.players.black);
      return {
        id: g.id,
        site: "lichess" as const,
        white: { name: white, rating: g.players.white.rating },
        black: { name: black, rating: g.players.black.rating },
        result:
          g.winner === "white"
            ? ("1-0" as const)
            : g.winner === "black"
              ? ("0-1" as const)
              : ["draw", "stalemate"].includes(g.status ?? "")
                ? ("1/2-1/2" as const)
                : ("*" as const),
        date: new Date(g.lastMoveAt ?? g.createdAt).toISOString(),
        speed: g.speed,
        url: `https://lichess.org/${g.id}`,
        pgn: g.pgn!,
        userColor:
          white.toLowerCase() === me
            ? ("w" as const)
            : black.toLowerCase() === me
              ? ("b" as const)
              : undefined,
      };
    });
}
export async function fetchLichess(
  user: string,
  signal?: AbortSignal,
  limit = 25,
): Promise<OnlineGame[]> {
  const name = cleanUser(user);
  const r = await fetch(
    `https://lichess.org/api/games/user/${encodeURIComponent(name)}?max=${limit}&pgnInJson=true&clocks=false&evals=false&opening=false`,
    { signal, headers: { Accept: "application/x-ndjson" } },
  );
  if (r.status === 404) throw new Error("No player with that username.");
  if (r.status === 429)
    throw new Error("Lichess is rate limiting requests. Try again in a minute.");
  if (!r.ok) throw new Error("Could not reach Lichess. Try again.");
  const lines = (await r.text())
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as LichessGame);
  return fromLichess(lines, name);
}
export function fetchGames(site: Site, user: string, signal?: AbortSignal) {
  return site === "chess.com"
    ? fetchChessCom(user, signal)
    : fetchLichess(user, signal);
}
