/* "Search player" in Game review: find any chess.com player, then pick one of
   their recent games to review. */
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ExternalLink, Loader2, UserRound, X } from "lucide-react";
import { fetchPlayer, validUsername, type PlayerData, type ScoutGame } from "../scout/scout";
import { rememberSeen } from "../scout/suggest";
import { remember, SearchBox } from "../pages/ScoutPage";

export function PlayerGames({
  onOpen,
  onClose,
}: {
  onOpen: (game: ScoutGame) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(""),
    [user, setUser] = useState<string>(),
    [data, setData] = useState<PlayerData>(),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [timeClass, setTimeClass] = useState("all"),
    [shown, setShown] = useState(25);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  useEffect(() => {
    if (!user) return;
    const ctrl = new AbortController();
    setLoading(true);
    setError("");
    setData(undefined);
    setTimeClass("all");
    setShown(25);
    fetchPlayer(user, ctrl.signal)
      .then((d) => {
        setData(d);
        remember(d.profile.username);
        rememberSeen(d.games.map((g) => g.opponent));
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setError(e.message);
      })
      .finally(() => setLoading(false));
    return () => ctrl.abort();
  }, [user]);

  const classes = useMemo(() => [...new Set(data?.games.map((g) => g.timeClass) ?? [])], [data]);
  const games = useMemo(
    () => (data ? (timeClass === "all" ? data.games : data.games.filter((g) => g.timeClass === timeClass)) : []),
    [data, timeClass],
  );

  function pick(name: string) {
    const clean = name.trim().replace(/^@/, "");
    if (!validUsername(clean)) {
      setError("Type a chess.com username (letters, numbers, - and _).");
      return;
    }
    setQuery(clean);
    setUser(clean.toLowerCase());
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal pg-modal" role="dialog" aria-modal="true" aria-labelledby="pg-title">
        <button className="modal-close icon-button" aria-label="Close" onClick={onClose}>
          <X size={20} />
        </button>
        <h2 id="pg-title">{data ? "Pick a game to review" : "Search a player"}</h2>
        {!data && <p className="sc-muted">Find any chess.com player and review one of their games.</p>}
        <SearchBox
          query={query}
          setQuery={setQuery}
          loading={loading}
          onSubmit={(e) => {
            e.preventDefault();
            pick(query);
          }}
          onPick={pick}
        />
        {error && (
          <p className="sc-error" role="alert">
            {error}
          </p>
        )}
        {loading && (
          <div className="sc-loading" role="status">
            <Loader2 className="spin" size={18} /> Loading games…
          </div>
        )}
        {data && (
          <>
            <div className="pg-player">
              {data.profile.avatar ? (
                <img src={data.profile.avatar} alt="" width={44} height={44} />
              ) : (
                <span className="sc-sugg-avatar">
                  <UserRound size={18} />
                </span>
              )}
              <div>
                <strong>
                  {data.profile.title && <span className="sc-title">{data.profile.title}</span>} {data.profile.username}
                </strong>
                <span className="sc-muted">{data.games.length} recent games</span>
              </div>
              <button
                className="secondary"
                onClick={() => {
                  setData(undefined);
                  setUser(undefined);
                  setQuery("");
                }}
              >
                <ArrowLeft size={14} /> Other player
              </button>
            </div>
            {classes.length > 1 && (
              <div className="sc-filter small" role="tablist" aria-label="Time control">
                {["all", ...classes].map((c) => (
                  <button
                    key={c}
                    role="tab"
                    aria-selected={timeClass === c}
                    className={timeClass === c ? "is-on" : ""}
                    onClick={() => setTimeClass(c)}
                  >
                    {c === "all" ? "All" : c}
                  </button>
                ))}
              </div>
            )}
            {!games.length ? (
              <p className="sc-muted">No standard chess games in the last few months.</p>
            ) : (
              <ul className="sc-games pg-games">
                {games.slice(0, shown).map((g) => (
                  <li key={g.id}>
                    <span className={`sc-result sc-${g.outcome}`}>
                      {g.outcome === "win" ? "W" : g.outcome === "loss" ? "L" : "D"}
                    </span>
                    <span className={`sc-side sc-side-${g.color}`} aria-label={g.color === "w" ? "White" : "Black"} />
                    <span className="sc-opp">
                      <b>vs {g.opponent}</b>{" "}
                      {g.opponentRating && <span className="sc-muted">({g.opponentRating})</span>}
                      <small>{g.opening}</small>
                    </span>
                    <span className="sc-muted sc-meta">
                      {g.timeClass} · {g.moves} moves
                      <br />
                      {new Date(g.date).toLocaleDateString()}
                    </span>
                    <button className="primary" onClick={() => onOpen(g)}>
                      Review
                    </button>
                    {g.url && (
                      <a href={g.url} target="_blank" rel="noreferrer" aria-label="Open on chess.com" className="sc-ext">
                        <ExternalLink size={15} />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {games.length > shown && (
              <button className="secondary full" onClick={() => setShown((n) => n + 25)}>
                Show more ({games.length - shown} left)
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
