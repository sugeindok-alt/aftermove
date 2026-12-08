import { useEffect, useState } from "react";
import { History, ArrowUpRight, Trash2, Search } from "lucide-react";
import { loadHistory, deleteGame } from "../game/history";
import type { SavedGame } from "../game/history";
export function HistoryPage({
  onOpen,
  onPlay,
}: {
  onOpen: (g: SavedGame) => void;
  onPlay: () => void;
}) {
  const [games, setGames] = useState(loadHistory),
    [search, setSearch] = useState(""),
    [deleting, setDeleting] = useState<string | null>(null);
  useEffect(() => {
    const refresh = () => setGames(loadHistory());
    window.addEventListener("aftermove-history", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("aftermove-history", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  const filtered = games.filter((g) =>
    `${g.opponent} ${g.headers.White} ${g.headers.Black} ${g.result}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <section className="history-page">
      {games.length ? (
        <>
          <div className="history-heading">
            <div>
              <span className="eyebrow">HISTORY</span>
              <h2>Your collection.</h2>
              <p>{games.length} games · saved on this device</p>
            </div>
            <label className="history-search">
              <Search size={15} />
              <input
                aria-label="Search games"
                placeholder="Find a game…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          </div>
          <div className="history-table">
            <div className="history-table-header">
              <span>GAME / OPPONENT</span>
              <span>RESULT</span>
              <span>ACCURACY</span>
              <span />
            </div>
            {filtered.map((g) => (
              <div className="history-game" key={g.id}>
                <button className="history-opponent" onClick={() => onOpen(g)}>
                  <span className="history-piece">♞</span>
                  <span>
                    <strong>{g.opponent}</strong>
                    <small>
                      {new Date(g.date).toLocaleDateString(undefined, {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}{" "}
                      · {Math.ceil(g.moves.length / 2)} moves
                    </small>
                  </span>
                </button>
                <div>
                  <b>{g.result === "1/2-1/2" ? "½–½" : g.result}</b>
                  <small>{g.reason}</small>
                </div>
                <div>
                  <b>
                    {g.accuracy
                      ? `${g.accuracy.w.toFixed(1)} / ${g.accuracy.b.toFixed(1)}`
                      : "—"}
                  </b>
                  <small>White / Black</small>
                </div>
                <div className="history-actions">
                  <button
                    className="icon-button"
                    aria-label={`Review ${g.opponent}`}
                    onClick={() => onOpen(g)}
                  >
                    <ArrowUpRight size={18} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label={`Delete ${g.opponent}`}
                    onClick={() => setDeleting(g.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
          {!filtered.length && (
            <p className="notice">No games match this search.</p>
          )}
        </>
      ) : (
        <div className="history-empty">
          <History size={35} />
          <h2>Your story is just beginning.</h2>
          <p>
            Finished games and completed imported reviews are saved
            automatically here.
          </p>
          <button className="primary" onClick={onPlay}>
            Play a game
          </button>
        </div>
      )}
      {deleting && (
        <div className="modal-backdrop">
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label="Delete saved game"
          >
            <h2>Remove this game?</h2>
            <p>
              This removes the saved game from this browser. Export its PGN
              first if you want a copy.
            </p>
            <button
              className="primary full"
              onClick={() => {
                deleteGame(deleting);
                setDeleting(null);
              }}
            >
              Delete game
            </button>
            <button
              className="secondary full"
              onClick={() => setDeleting(null)}
            >
              Keep game
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
