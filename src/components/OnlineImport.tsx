import { useEffect, useRef, useState } from "react";
import { ArrowRight, ExternalLink, Search } from "lucide-react";
import {
  fetchGames,
  rememberUser,
  savedUsers,
  validUser,
  type OnlineGame,
  type Site,
} from "../game/online";

const outcome = (g: OnlineGame) => {
  if (g.result === "1/2-1/2") return "draw";
  if (g.result === "*" || !g.userColor) return "none";
  return (g.result === "1-0") === (g.userColor === "w") ? "win" : "loss";
};
const when = (iso: string) => {
  const d = new Date(iso),
    days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days < 1) return "Today";
  if (days < 2) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

/** Pick a recent game from chess.com or Lichess and open it for review. */
export function OnlineImport({
  site,
  onOpen,
}: {
  site: Site;
  onOpen: (game: OnlineGame) => void;
}) {
  const [user, setUser] = useState(() => savedUsers()[site] || ""),
    [games, setGames] = useState<OnlineGame[] | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  const request = useRef<AbortController>();
  async function search(name = user) {
    if (!validUser(name)) {
      setError("Enter a valid username.");
      return;
    }
    request.current?.abort();
    const ctrl = new AbortController();
    request.current = ctrl;
    setLoading(true);
    setError("");
    try {
      const found = await fetchGames(site, name, ctrl.signal);
      if (ctrl.signal.aborted) return;
      rememberUser(site, name.trim());
      setGames(found);
      if (!found.length) setError("No recent standard games for this player.");
    } catch (e) {
      if (!ctrl.signal.aborted)
        setError(
          (e as Error).name === "TypeError"
            ? "Could not reach the site. Check your connection."
            : (e as Error).message,
        );
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  }
  // Returning players see their latest games straight away.
  useEffect(() => {
    const saved = savedUsers()[site];
    setUser(saved || "");
    setGames(null);
    setError("");
    if (saved) void search(saved);
    return () => request.current?.abort();
  }, [site]);
  return (
    <div className="online-import">
      <form
        className="online-search"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <input
          aria-label={`${site} username`}
          placeholder={`Your ${site === "chess.com" ? "chess.com" : "Lichess"} username`}
          value={user}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setUser(e.target.value)}
        />
        <button className="primary" disabled={loading || !user.trim()}>
          <Search size={16} />
          {loading ? "Loading" : "Find games"}
        </button>
      </form>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {loading && !games && <p className="micro">Fetching recent games…</p>}
      {games && games.length > 0 && (
        <ul className="online-games" aria-label="Recent games">
          {games.map((g) => {
            const me = g.userColor,
              opp = me === "w" ? g.black : me === "b" ? g.white : null,
              o = outcome(g);
            return (
              <li key={g.id}>
                <button onClick={() => onOpen(g)}>
                  <span className={`game-outcome ${o}`} aria-label={o}>
                    {o === "win" ? "W" : o === "loss" ? "L" : o === "draw" ? "½" : "·"}
                  </span>
                  <span className="game-players">
                    <strong>
                      {opp
                        ? `vs ${opp.name}`
                        : `${g.white.name} vs ${g.black.name}`}
                      {opp?.rating ? <small> ({opp.rating})</small> : null}
                    </strong>
                    <small>
                      {me ? (me === "w" ? "White" : "Black") + " · " : ""}
                      {g.speed ? g.speed[0].toUpperCase() + g.speed.slice(1) + " · " : ""}
                      {when(g.date)}
                    </small>
                  </span>
                  <span className="game-open">
                    Review
                    <ArrowRight size={14} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <small className="online-note">
        Uses the public {site === "chess.com" ? "chess.com" : "Lichess"} API. Only the
        username is sent.{" "}
        <a
          href={site === "chess.com" ? "https://www.chess.com/news/view/published-data-api" : "https://lichess.org/api"}
          target="_blank"
          rel="noreferrer"
        >
          API info <ExternalLink size={11} />
        </a>
      </small>
    </div>
  );
}
