/* Username suggestions for the Players search. chess.com has no public search
   API, so suggestions come from names we can know: the player's own recent
   searches, every titled player on chess.com (the public /pub/titled lists),
   opponents seen in games already loaded, and the exact name typed if such an
   account exists. Avatars come from each player's public profile. */

export type Suggestion = { username: string; title?: string; avatar?: string; name?: string; recent?: boolean };

const TITLES = ["GM", "WGM", "IM", "WIM", "FM", "WFM", "CM", "WCM", "NM", "WNM"] as const;
const TITLED_KEY = "aftermove.scout-titled.v1";
const SEEN_KEY = "aftermove.scout-seen.v1";
const DAY = 24 * 60 * 60 * 1000;

type TitledCache = { at: number; names: Record<string, string> };
let titled: Record<string, string> | undefined;
let titledLoading: Promise<Record<string, string>> | undefined;

/** username (lower case) → title, for every titled chess.com player. Cached a day. */
export function loadTitled(): Promise<Record<string, string>> {
  if (titled) return Promise.resolve(titled);
  try {
    const cached = JSON.parse(localStorage.getItem(TITLED_KEY) || "null") as TitledCache | null;
    if (cached && Date.now() - cached.at < DAY) return Promise.resolve((titled = cached.names));
  } catch {
    /* Rebuild below. */
  }
  return (titledLoading ??= (async () => {
    const names: Record<string, string> = {};
    for (const t of TITLES) {
      try {
        const r = await fetch(`https://api.chess.com/pub/titled/${t}`);
        if (!r.ok) continue;
        const { players } = (await r.json()) as { players: string[] };
        for (const p of players) names[p.toLowerCase()] ??= t;
      } catch {
        /* Suggestions still work with fewer names. */
      }
    }
    titled = names;
    try {
      localStorage.setItem(TITLED_KEY, JSON.stringify({ at: Date.now(), names }));
    } catch {
      /* Too big for storage on this device: keep it in memory. */
    }
    return names;
  })());
}

/** The titled list if it is already here, without waiting. */
export function titledNow(): Record<string, string> | undefined {
  if (titled) return titled;
  try {
    const cached = JSON.parse(localStorage.getItem(TITLED_KEY) || "null") as TitledCache | null;
    if (cached && Date.now() - cached.at < DAY) return (titled = cached.names);
  } catch {
    /* Not cached. */
  }
  return undefined;
}

export function seenNames(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) || "[]");
  } catch {
    return [];
  }
}
/** Remember opponents' names so they can be suggested later. */
export function rememberSeen(names: string[]) {
  const all = [...new Set([...names, ...seenNames()])].slice(0, 3000);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(all));
  } catch {
    /* Optional. */
  }
}

/** Pure ranking: recent searches first, then titled players, then seen names. */
export function rankNames(
  query: string,
  recent: string[],
  titledNames: Record<string, string>,
  seen: string[],
  limit = 8,
): Suggestion[] {
  const q = query.trim().replace(/^@/, "").toLowerCase();
  if (!q) return recent.slice(0, limit).map((username) => ({ username, recent: true }));
  const out: Suggestion[] = [];
  const have = new Set<string>();
  const add = (username: string, extra: Partial<Suggestion> = {}) => {
    const key = username.toLowerCase();
    if (have.has(key) || out.length >= limit) return;
    have.add(key);
    out.push({ username, title: titledNames[key], ...extra });
  };
  for (const n of recent) if (n.toLowerCase().startsWith(q)) add(n, { recent: true });
  if (titledNames[q]) add(q);
  const titledMatches = Object.keys(titledNames)
    .filter((n) => n.startsWith(q))
    .sort(
      (a, b) =>
        TITLES.indexOf(titledNames[a] as (typeof TITLES)[number]) -
          TITLES.indexOf(titledNames[b] as (typeof TITLES)[number]) ||
        a.length - b.length ||
        a.localeCompare(b),
    );
  for (const n of titledMatches) add(n);
  for (const n of seen) if (n.toLowerCase().startsWith(q)) add(n);
  return out;
}

type Profile = { avatar?: string; title?: string; name?: string; username: string };
const profiles = new Map<string, Promise<Profile | null>>();

/** Public profile (for the avatar), fetched once per name. null = no such player. */
export function profileOf(username: string): Promise<Profile | null> {
  const key = username.toLowerCase();
  let p = profiles.get(key);
  if (!p) {
    p = fetch(`https://api.chess.com/pub/player/${encodeURIComponent(key)}`)
      .then((r) => (r.ok ? (r.json() as Promise<Profile>) : r.status === 404 ? null : Promise.reject(new Error(String(r.status)))))
      .catch(() => {
        profiles.delete(key); // Try again later after a network error or rate limit.
        return null;
      });
    profiles.set(key, p);
  }
  return p;
}
