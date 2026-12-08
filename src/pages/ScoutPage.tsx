import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ExternalLink,
  Loader2,
  Search,
  Square,
  ThumbsDown,
  ThumbsUp,
  UserRound,
  Zap,
} from "lucide-react";
import { navigate } from "../router";
import {
  fetchPlayer,
  scout,
  validUsername,
  type Insight,
  type PlayerData,
  type Record3,
  type ScoutGame,
} from "../scout/scout";
import { scanGames, type EngineScan } from "../scout/engine-scan";
import { loadTitled, profileOf, rankNames, rememberSeen, seenNames, titledNow, type Suggestion } from "../scout/suggest";
import { EnginePool } from "../engine/pool";
import { CLASSES, type Classification } from "../review/config";

const RECENT = "aftermove.scout-recent.v1";
export function recent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT) || "[]");
  } catch {
    return [];
  }
}
export function remember(name: string) {
  try {
    const list = [name, ...recent().filter((n) => n.toLowerCase() !== name.toLowerCase())].slice(0, 6);
    localStorage.setItem(RECENT, JSON.stringify(list));
  } catch {
    /* Optional. */
  }
}

const RATINGS = [
  ["chess_rapid", "Rapid"],
  ["chess_blitz", "Blitz"],
  ["chess_bullet", "Bullet"],
  ["chess_daily", "Daily"],
] as const;
const SHOWN: Classification[] = ["Brilliant", "Great", "Best", "Excellent", "Good", "Book", "Inaccuracy", "Mistake", "Miss", "Blunder"];
const ENDINGS: Record<string, string> = {
  checkmated: "Checkmate",
  resigned: "Resignation",
  timeout: "Time",
  abandoned: "Abandoned",
  agreed: "Agreed draw",
  repetition: "Repetition",
  stalemate: "Stalemate",
  insufficient: "Insufficient material",
  "50move": "50-move rule",
  timevsinsufficient: "Time vs. insufficient material",
  kingofthehill: "King of the hill",
  threecheck: "Three-check",
  bughousepartnerlose: "Bughouse partner",
};

function Bar({ r }: { r: Record3 }) {
  const w = (r.win / Math.max(1, r.games)) * 100;
  const d = (r.draw / Math.max(1, r.games)) * 100;
  return (
    <div className="sc-bar" aria-label={`${r.win} wins, ${r.draw} draws, ${r.loss} losses`}>
      <i className="sc-win" style={{ width: `${w}%` }} />
      <i className="sc-draw" style={{ width: `${d}%` }} />
      <i className="sc-loss" style={{ width: `${100 - w - d}%` }} />
    </div>
  );
}
function Wdl({ r }: { r: Record3 }) {
  return (
    <span className="sc-wdl">
      <b className="sc-w">{r.win}</b> / <b className="sc-d">{r.draw}</b> / <b className="sc-l">{r.loss}</b>
    </span>
  );
}

function Insights({ items }: { items: Insight[] }) {
  const good = items.filter((i) => i.kind === "good");
  const bad = items.filter((i) => i.kind === "bad");
  const list = (xs: Insight[], empty: string) =>
    xs.length ? (
      <ul>
        {xs.map((i) => (
          <li key={i.title}>
            <strong>{i.title}</strong>
            <span>{i.detail}</span>
          </li>
        ))}
      </ul>
    ) : (
      <p className="sc-muted">{empty}</p>
    );
  return (
    <div className="sc-insights">
      <section className="sc-card sc-good">
        <h3>
          <ThumbsUp size={16} /> Good at
        </h3>
        {list(good, "Nothing stands out yet. Analyze games with Stockfish for more.")}
      </section>
      <section className="sc-card sc-bad">
        <h3>
          <ThumbsDown size={16} /> Bad at
        </h3>
        {list(bad, "No clear weakness in these games.")}
      </section>
    </div>
  );
}

export function SearchBox({
  query,
  setQuery,
  loading,
  onSubmit,
  onPick,
}: {
  query: string;
  setQuery: (q: string) => void;
  loading: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onPick: (name: string) => void;
}) {
  const [open, setOpen] = useState(false),
    [items, setItems] = useState<Suggestion[]>([]),
    [active, setActive] = useState(-1),
    [titledReady, setTitledReady] = useState(0);
  const box = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const timer = setTimeout(async () => {
      const q = query.trim().replace(/^@/, "").toLowerCase();
      const titled = titledNow();
      // First time: fetch the titled players' list, then suggest again.
      if (!titled) void loadTitled().then(() => setTitledReady((n) => n + 1));
      let list = rankNames(q, recent(), titled ?? {}, seenNames());
      setItems(list);
      setActive(-1);
      // The exact name typed, if such an account exists, goes first.
      if (q.length >= 3 && validUsername(q) && !list.some((s) => s.username.toLowerCase() === q)) {
        const exact = await profileOf(q);
        if (!alive) return;
        if (exact) {
          list = [{ username: exact.username, title: exact.title, avatar: exact.avatar, name: exact.name }, ...list].slice(0, 8);
          setItems(list);
        }
      }
      // Fill in avatars, a few at a time to stay under chess.com's rate limit.
      const queue = [...list];
      const worker = async () => {
        for (let s = queue.shift(); s && alive; s = queue.shift()) {
          const p = await profileOf(s.username);
          if (!alive || !p) continue;
          setItems((cur) =>
            cur.map((c) =>
              c.username.toLowerCase() === s!.username.toLowerCase()
                ? { ...c, avatar: p.avatar, name: p.name, title: c.title ?? p.title, username: p.username || c.username }
                : c,
            ),
          );
        }
      };
      await Promise.all([worker(), worker(), worker()]);
    }, 180);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query, open, titledReady]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const shown = open && items.length > 0;
  return (
    <form
      ref={box}
      className="sc-search"
      onSubmit={(e) => {
        if (active >= 0 && items[active]) {
          e.preventDefault();
          setOpen(false);
          setQuery(items[active].username);
          onPick(items[active].username);
          return;
        }
        setOpen(false);
        onSubmit(e);
      }}
    >
      <Search size={17} aria-hidden />
      <input
        aria-label="chess.com username"
        placeholder="chess.com username"
        value={query}
        role="combobox"
        aria-expanded={shown}
        aria-controls="sc-suggestions"
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `sc-sugg-${active}` : undefined}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(items.length - 1, a + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(-1, a - 1));
          } else if (e.key === "Escape") setOpen(false);
        }}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
      />
      <button className="primary" disabled={loading}>
        {loading ? <Loader2 className="spin" size={16} /> : <ArrowRight size={16} />}
        Search
      </button>
      {shown && (
        <ul className="sc-suggest" id="sc-suggestions" role="listbox" aria-label="Suggested players">
          {items.map((s, i) => (
            <li
              key={s.username}
              id={`sc-sugg-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? "is-active" : ""}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                setOpen(false);
                setQuery(s.username);
                onPick(s.username);
              }}
            >
              {s.avatar ? (
                <img src={s.avatar} alt="" width={32} height={32} loading="lazy" />
              ) : (
                <span className="sc-sugg-avatar">
                  <UserRound size={16} />
                </span>
              )}
              <span className="sc-sugg-name">
                <span>
                  {s.title && <span className="sc-title">{s.title}</span>} {s.username}
                </span>
                {s.name && <small>{s.name}</small>}
              </span>
              {s.recent && <small className="sc-sugg-tag">Recent</small>}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

export function ScoutPage({
  user,
  onReview,
}: {
  user?: string;
  onReview: (game: ScoutGame) => void;
}) {
  const [query, setQuery] = useState(user ?? ""),
    [data, setData] = useState<PlayerData>(),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [openingSide, setOpeningSide] = useState<"w" | "b">("w"),
    [timeFilter, setTimeFilter] = useState("all"),
    [scanCount, setScanCount] = useState(10),
    [scan, setScan] = useState<EngineScan>(),
    [scanning, setScanning] = useState<{ done: number; of: number; fraction: number }>(),
    [scanError, setScanError] = useState(""),
    [shown, setShown] = useState(20);
  const scanCtrl = useRef<AbortController>();
  const pool = useRef<EnginePool>();

  useEffect(() => () => {
    scanCtrl.current?.abort();
    pool.current?.dispose();
  }, []);

  useEffect(() => {
    if (!user || user.toLowerCase() === data?.profile.username.toLowerCase()) return;
    setQuery(user);
    const ctrl = new AbortController();
    scanCtrl.current?.abort();
    setScan(undefined);
    setScanning(undefined);
    setScanError("");
    setLoading(true);
    setError("");
    setData(undefined);
    setShown(20);
    setTimeFilter("all");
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const games = useMemo(
    () => (data ? (timeFilter === "all" ? data.games : data.games.filter((g) => g.timeClass === timeFilter)) : []),
    [data, timeFilter],
  );
  const s = useMemo(() => scout(games), [games]);
  const classes = useMemo(() => [...new Set(data?.games.map((g) => g.timeClass) ?? [])], [data]);

  function search(e: React.FormEvent) {
    e.preventDefault();
    const name = query.trim().replace(/^@/, "");
    if (!validUsername(name)) {
      setError("Type a chess.com username (letters, numbers, - and _).");
      return;
    }
    navigate("players", [name.toLowerCase()]);
  }

  async function runScan() {
    if (!games.length) return;
    scanCtrl.current?.abort();
    const ctrl = new AbortController();
    scanCtrl.current = ctrl;
    pool.current ??= new EnginePool();
    const list = games.slice(0, scanCount);
    setScan(undefined);
    setScanError("");
    setScanning({ done: 0, of: list.length, fraction: 0 });
    try {
      const result = await scanGames(
        list,
        pool.current,
        ctrl.signal,
        (sc, done) => {
          if (ctrl.signal.aborted) return;
          setScan(sc);
          setScanning((p) => p && { ...p, done });
        },
        (fraction) => {
          if (!ctrl.signal.aborted) setScanning((p) => p && { ...p, fraction });
        },
      );
      if (!ctrl.signal.aborted) setScan(result);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setScanError((e as Error).message);
    } finally {
      if (scanCtrl.current === ctrl) setScanning(undefined);
    }
  }
  function stopScan() {
    scanCtrl.current?.abort();
    pool.current?.stop();
    setScanning(undefined);
  }

  const profile = data?.profile;
  const stats = data?.stats;
  const allInsights = [...(scan?.insights ?? []), ...s.insights];
  const openings = s.openings.filter((o) => o.color === openingSide);

  return (
    <div className="scout-page">
      <header className="sc-hero">
        <h2>Scout a chess.com player</h2>
        <p>Ratings, recent games, openings, strengths and weaknesses. Stockfish 19 can go through their games to count brilliant moves and blunders.</p>
        <SearchBox query={query} setQuery={setQuery} loading={loading} onSubmit={search} onPick={(n) => navigate("players", [n.toLowerCase()])} />
        {!data && !loading && recent().length > 0 && (
          <div className="sc-recent">
            {recent().map((n) => (
              <button key={n} type="button" onClick={() => navigate("players", [n.toLowerCase()])}>
                {n}
              </button>
            ))}
          </div>
        )}
        {error && <p className="sc-error" role="alert">{error}</p>}
      </header>

      {loading && (
        <div className="sc-loading" role="status">
          <Loader2 className="spin" size={20} /> Loading games from chess.com…
        </div>
      )}

      {profile && stats && data && (
        <>
          <section className="sc-card sc-profile">
            {profile.avatar ? (
              <img src={profile.avatar} alt="" width={72} height={72} />
            ) : (
              <span className="sc-avatar"><UserRound size={34} /></span>
            )}
            <div>
              <h3>
                {profile.title && <span className="sc-title">{profile.title}</span>}
                {profile.username}
              </h3>
              {profile.name && <p>{profile.name}</p>}
              <p className="sc-muted">
                {profile.country && <>{profile.country.split("/").pop()} · </>}
                {profile.joined && <>Joined {new Date(profile.joined * 1000).getFullYear()} · </>}
                {profile.followers !== undefined && <>{profile.followers} followers · </>}
                {profile.league && <>{profile.league} league · </>}
                {profile.last_online && <>Last online {new Date(profile.last_online * 1000).toLocaleDateString()}</>}
              </p>
            </div>
            <a className="sc-link" href={profile.url ?? `https://www.chess.com/member/${profile.username}`} target="_blank" rel="noreferrer">
              chess.com <ExternalLink size={14} />
            </a>
          </section>

          <section className="sc-ratings">
            {RATINGS.map(([key, label]) => {
              const r = stats[key];
              if (!r?.last) return null;
              const rec = r.record;
              return (
                <div className="sc-card sc-rating" key={key}>
                  <span className="sc-label">{label}</span>
                  <strong>{r.last.rating}</strong>
                  {r.best && <span className="sc-muted">Best {r.best.rating}</span>}
                  {rec && (
                    <span className="sc-muted">
                      {rec.win + rec.loss + rec.draw} games · {Math.round(((rec.win + rec.draw / 2) / Math.max(1, rec.win + rec.loss + rec.draw)) * 100)}%
                    </span>
                  )}
                </div>
              );
            })}
            {stats.tactics?.highest && (
              <div className="sc-card sc-rating">
                <span className="sc-label">Puzzles</span>
                <strong>{stats.tactics.highest.rating}</strong>
                <span className="sc-muted">Highest</span>
              </div>
            )}
            {stats.puzzle_rush?.best && (
              <div className="sc-card sc-rating">
                <span className="sc-label">Puzzle Rush</span>
                <strong>{stats.puzzle_rush.best.score}</strong>
                <span className="sc-muted">Best run</span>
              </div>
            )}
          </section>

          {!data.games.length ? (
            <p className="sc-card sc-muted">No standard chess games found in the last few months.</p>
          ) : (
            <>
              <div className="sc-filter" role="tablist" aria-label="Time control">
                {["all", ...classes].map((c) => (
                  <button
                    key={c}
                    role="tab"
                    aria-selected={timeFilter === c}
                    className={timeFilter === c ? "is-on" : ""}
                    onClick={() => setTimeFilter(c)}
                  >
                    {c === "all" ? `All (${data.games.length})` : c}
                  </button>
                ))}
              </div>

              <section className="sc-summary">
                <div className="sc-card">
                  <span className="sc-label">Last {s.games} games</span>
                  <strong className="sc-big">{s.overall.score}%</strong>
                  <Bar r={s.overall} />
                  <Wdl r={s.overall} />
                </div>
                <div className="sc-card">
                  <span className="sc-label">As White</span>
                  <strong className="sc-big">{s.byColor.w.score}%</strong>
                  <Bar r={s.byColor.w} />
                  <Wdl r={s.byColor.w} />
                </div>
                <div className="sc-card">
                  <span className="sc-label">As Black</span>
                  <strong className="sc-big">{s.byColor.b.score}%</strong>
                  <Bar r={s.byColor.b} />
                  <Wdl r={s.byColor.b} />
                </div>
                <div className="sc-card">
                  <span className="sc-label">Accuracy (chess.com)</span>
                  <strong className="sc-big">{s.averageAccuracy ? `${s.averageAccuracy.toFixed(1)}%` : "—"}</strong>
                  <span className="sc-muted">
                    {s.accuracyGames ? `From ${s.accuracyGames} reviewed games` : "None of these games were reviewed on chess.com"}
                  </span>
                </div>
              </section>

              <section className="sc-card sc-scan">
                <div className="sc-scan-head">
                  <h3>
                    <Zap size={16} /> Stockfish 19 analysis
                  </h3>
                  {scanning ? (
                    <button className="secondary" onClick={stopScan}>
                      <Square size={14} /> Stop
                    </button>
                  ) : (
                    <div className="sc-scan-run">
                      <select aria-label="Games to analyze" value={scanCount} onChange={(e) => setScanCount(+e.target.value)}>
                        {[5, 10, 20].map((n) => (
                          <option key={n} value={n}>
                            Last {Math.min(n, games.length)} games
                          </option>
                        ))}
                      </select>
                      <button className="primary" onClick={() => void runScan()}>
                        {scan ? "Analyze again" : "Analyze"}
                      </button>
                    </div>
                  )}
                </div>
                {!scan && !scanning && (
                  <p className="sc-muted">
                    Reviews each game at depth 21, about 10 seconds a game, and counts {profile.username}'s brilliant moves, blunders and accuracy by phase. Runs on this device.
                  </p>
                )}
                {scanning && (
                  <div className="sc-progress">
                    <div className="progress-track">
                      <i style={{ width: `${scanning.fraction * 100}%` }} />
                    </div>
                    <span className="sc-muted">
                      Game {Math.min(scanning.done + 1, scanning.of)} of {scanning.of} · about {Math.max(1, Math.round((scanning.of - scanning.fraction * scanning.of) * 10))} s left
                    </span>
                  </div>
                )}
                {scanError && <p className="sc-error">{scanError}</p>}
                {scan && (
                  <>
                    <div className="sc-classes">
                      {SHOWN.map((k) => (
                        <div key={k} className="sc-class" style={{ "--c": CLASSES[k].color } as React.CSSProperties}>
                          <span className="sc-icon">{CLASSES[k].icon}</span>
                          <strong>{scan.counts[k]}</strong>
                          <span>{k}</span>
                        </div>
                      ))}
                    </div>
                    <div className="sc-phases">
                      <div>
                        <span className="sc-label">Accuracy</span>
                        <strong>{scan.accuracy}%</strong>
                      </div>
                      {(["opening", "middlegame", "endgame"] as const).map((p) =>
                        scan.phases[p] !== undefined ? (
                          <div key={p}>
                            <span className="sc-label">{p}</span>
                            <strong>{scan.phases[p]}%</strong>
                          </div>
                        ) : null,
                      )}
                      <div>
                        <span className="sc-label">Games</span>
                        <strong>{scan.games}</strong>
                      </div>
                    </div>
                    {scan.motifs.length > 0 && (
                      <p className="sc-muted">
                        Most missed patterns: {scan.motifs.slice(0, 4).map((m) => `${m.label} (${m.count})`).join(", ")}
                      </p>
                    )}
                    {scan.brilliantGames.length > 0 && (
                      <div className="sc-brilliants">
                        <span className="sc-label">Brilliant moves in</span>
                        {scan.brilliantGames.map((b) => {
                          const g = data.games.find((x) => x.id === b.id);
                          return g ? (
                            <button key={b.id} className="secondary" onClick={() => onReview(g)}>
                              vs {g.opponent}
                            </button>
                          ) : null;
                        })}
                      </div>
                    )}
                    <p className="sc-note">Labels come from Aftermove's own review, so they can differ a little from chess.com's.</p>
                  </>
                )}
              </section>

              <Insights items={allInsights} />

              <section className="sc-card">
                <div className="sc-scan-head">
                  <h3>Openings</h3>
                  <div className="sc-filter small" role="tablist" aria-label="Opening side">
                    {(["w", "b"] as const).map((c) => (
                      <button key={c} role="tab" aria-selected={openingSide === c} className={openingSide === c ? "is-on" : ""} onClick={() => setOpeningSide(c)}>
                        As {c === "w" ? "White" : "Black"}
                      </button>
                    ))}
                  </div>
                </div>
                <table className="sc-table">
                  <thead>
                    <tr>
                      <th>Opening</th>
                      <th>Games</th>
                      <th>W / D / L</th>
                      <th>Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {openings.slice(0, 12).map((o) => (
                      <tr key={o.name}>
                        <td>{o.name}</td>
                        <td>{o.record.games}</td>
                        <td><Wdl r={o.record} /></td>
                        <td className="sc-score">
                          <Bar r={o.record} />
                          <span>{o.record.score}%</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              <section className="sc-two">
                <div className="sc-card">
                  <h3>Time controls</h3>
                  <table className="sc-table">
                    <tbody>
                      {s.byTime.map((t) => (
                        <tr key={t.timeClass}>
                          <td className="sc-cap">{t.timeClass}</td>
                          <td>{t.record.games}</td>
                          <td><Wdl r={t.record} /></td>
                          <td>{t.record.score}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="sc-muted">
                    Against stronger players: {s.vsHigher.games ? `${s.vsHigher.score}% (${s.vsHigher.games})` : "—"} · against weaker: {s.vsLower.games ? `${s.vsLower.score}% (${s.vsLower.games})` : "—"}
                  </p>
                </div>
                <div className="sc-card">
                  <h3>How games end</h3>
                  <div className="sc-endings">
                    <div>
                      <span className="sc-label">Wins by</span>
                      {Object.entries(s.endings.wins).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
                        <p key={k}>{ENDINGS[k] ?? k} <b>{n}</b></p>
                      ))}
                    </div>
                    <div>
                      <span className="sc-label">Losses by</span>
                      {Object.entries(s.endings.losses).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
                        <p key={k}>{ENDINGS[k] ?? k} <b>{n}</b></p>
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              <section className="sc-card">
                <h3>Games</h3>
                <ul className="sc-games">
                  {games.slice(0, shown).map((g) => (
                    <li key={g.id}>
                      <span className={`sc-result sc-${g.outcome}`}>{g.outcome === "win" ? "W" : g.outcome === "loss" ? "L" : "D"}</span>
                      <span className={`sc-side sc-side-${g.color}`} aria-label={g.color === "w" ? "White" : "Black"} />
                      <span className="sc-opp">
                        <b>{g.opponent}</b> {g.opponentRating && <span className="sc-muted">({g.opponentRating})</span>}
                        <small>{g.opening}</small>
                      </span>
                      <span className="sc-muted sc-meta">
                        {g.timeClass} · {g.moves} moves{g.accuracy !== undefined && ` · ${g.accuracy.toFixed(1)}%`}
                        <br />
                        {new Date(g.date).toLocaleDateString()}
                      </span>
                      <button className="secondary" onClick={() => onReview(g)}>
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
                {games.length > shown && (
                  <button className="secondary full" onClick={() => setShown((n) => n + 20)}>
                    Show more ({games.length - shown} left)
                  </button>
                )}
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
