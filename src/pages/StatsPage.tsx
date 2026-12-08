import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  Flame,
  Target,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { loadHistory } from "../game/history";
import { loadProgress } from "../puzzles/model";
import {
  statsFor,
  type AccuracyPoint,
  type RatingPoint,
} from "../stats/model";
const value = (n: number | null) => (n === null ? "—" : n.toFixed(1));
export function StatsPage({
  onPractice,
  onPlay,
}: {
  onPractice: (tag: string) => void;
  onPlay: () => void;
}) {
  const [games, setGames] = useState(loadHistory),
    [puzzles, setPuzzles] = useState(loadProgress),
    [scope, setScope] = useState<"you" | "all">("you");
  useEffect(() => {
    const refresh = () => {
      setGames(loadHistory());
      setPuzzles(loadProgress());
    };
    for (const e of ["aftermove-history", "aftermove-puzzles", "storage"])
      window.addEventListener(e, refresh);
    return () => {
      for (const e of ["aftermove-history", "aftermove-puzzles", "storage"])
        window.removeEventListener(e, refresh);
    };
  }, []);
  const stats = useMemo(
    () => statsFor(games, puzzles, scope),
    [games, puzzles, scope],
  );
  return (
    <section className="stats-page">
      <div className="stats-heading">
        <div>
          <span className="eyebrow">THE BIGGER PICTURE</span>
          <h2>Your progress.</h2>
          <p>A record of the games you play and the ideas you discover.</p>
        </div>
        <div
          className="segmented stats-scope"
          aria-label="Review statistics scope"
        >
          <button
            className={scope === "you" ? "active" : ""}
            aria-pressed={scope === "you"}
            onClick={() => setScope("you")}
          >
            Your games
          </button>
          <button
            className={scope === "all" ? "active" : ""}
            aria-pressed={scope === "all"}
            onClick={() => setScope("all")}
          >
            All reviews
          </button>
        </div>
      </div>
      <div className="stat-totals">
        <div>
          <span>
            <TrendingUp size={17} />
            Average accuracy
          </span>
          <strong>
            {value(stats.average)}
            <small>{stats.reviewedCount} reviewed games</small>
          </strong>
        </div>
        <div>
          <span>
            <Trophy size={17} />
            Your games
          </span>
          <strong>
            {stats.personalCount}
            <small>bot games and your online games</small>
          </strong>
        </div>
        <div>
          <span>
            <Target size={17} />
            Puzzles solved
          </span>
          <strong>
            {stats.solved}
            <small>
              Rating {puzzles.rating} · Rush best {puzzles.highScore}
            </small>
          </strong>
        </div>
        <div>
          <span>
            <Flame size={17} />
            Current streaks
          </span>
          <strong>
            {stats.playedStreak}
            <small>
              days played · {stats.puzzleStreak} days solving puzzles
            </small>
          </strong>
        </div>
      </div>
      <div className="stats-grid">
        <article className="stats-card rating-history">
          <div className="stats-card-title">
            <h3>Estimated rating over time</h3>
            <TrendingUp size={18} />
          </div>
          <p>
            Each dot is one of your reviewed games; the line is the average of
            your last five. An estimate from accuracy, not an official rating.
          </p>
          {stats.form.recent !== null && (
            <div className="form-strip">
              <div>
                <small>Last {stats.form.recentCount} games</small>
                <strong>{value(stats.form.recent)}%</strong>
              </div>
              <div>
                <small>Change vs the 10 before</small>
                <strong
                  className={
                    stats.form.previous === null
                      ? ""
                      : stats.form.recent >= stats.form.previous
                        ? "up"
                        : "down"
                  }
                >
                  {stats.form.previous === null
                    ? "—"
                    : `${stats.form.recent >= stats.form.previous ? "+" : ""}${(stats.form.recent - stats.form.previous).toFixed(1)}`}
                </strong>
              </div>
              <div>
                <small>Wins in that stretch</small>
                <strong>
                  {stats.form.wins} / {stats.form.recentCount}
                </strong>
              </div>
            </div>
          )}
          <RatingChart points={stats.ratings} />
        </article>
        <article className="stats-card accuracy-history">
          <div className="stats-card-title">
            <h3>Accuracy over time</h3>
            <Activity size={18} />
          </div>
          <p>
            {scope === "you"
              ? "Your side, averaged by day."
              : "Both sides, averaged by day. Includes imported reviews."}
          </p>
          <AccuracyChart points={stats.timeline} all={scope === "all"} />
        </article>
        <article className="stats-card results-card">
          <div className="stats-card-title">
            <h3>At either end of the board</h3>
            <Trophy size={18} />
          </div>
          <p>Your results against computer opponents.</p>
          <div className="results-colors">
            {(["w", "b"] as const).map((c) => {
              const row = stats.colors[c];
              return (
                <div key={c}>
                  <div className="result-label">
                    <span className={`side-chip ${c}`}>
                      {c === "w" ? "♔" : "♚"}
                    </span>
                    <strong>As {c === "w" ? "White" : "Black"}</strong>
                    <small>{row.total} games</small>
                  </div>
                  <div
                    className="result-bar"
                    role="img"
                    aria-label={`${row.win} wins, ${row.draw} draws, ${row.loss} losses`}
                  >
                    <i
                      className="wins"
                      style={{
                        width: row.total
                          ? `${(row.win / row.total) * 100}%`
                          : "0",
                      }}
                    />
                    <i
                      className="draws"
                      style={{
                        width: row.total
                          ? `${(row.draw / row.total) * 100}%`
                          : "0",
                      }}
                    />
                    <i
                      className="losses"
                      style={{
                        width: row.total
                          ? `${(row.loss / row.total) * 100}%`
                          : "0",
                      }}
                    />
                  </div>
                  <div className="result-caption">
                    <span>{row.win} wins</span>
                    <span>{row.draw} draws</span>
                    <span>{row.loss} losses</span>
                  </div>
                </div>
              );
            })}
          </div>
        </article>
        <article className="stats-card">
          <div className="stats-card-title">
            <h3>Your opponents</h3>
            <span className="stat-caption">Win rate</span>
          </div>
          <div className="stat-rows">
            {stats.bots.length ? (
              stats.bots.map((b) => (
                <div className="stat-row" key={b.id}>
                  <span>
                    <strong>{b.name}</strong>
                    <small>
                      {b.total} games · {b.draw} draws
                    </small>
                  </span>
                  <div className="mini-track">
                    <i style={{ width: `${(b.win / b.total) * 100}%` }} />
                  </div>
                  <b>{Math.round((b.win / b.total) * 100)}%</b>
                </div>
              ))
            ) : (
              <Empty
                text="Play a bot to start your record."
                action="Play a game"
                onClick={onPlay}
              />
            )}
          </div>
        </article>
        <article className="stats-card openings-card">
          <div className="stats-card-title">
            <h3>Opening repertoire</h3>
            <span className="stat-caption">Your bot games</span>
          </div>
          <p>Ranked by score, then average accuracy.</p>
          {stats.openings.length ? (
            <div className="opening-table">
              <div className="opening-table-head">
                <span>Opening / games</span>
                <span>Score</span>
                <span>Accuracy</span>
              </div>
              {[
                ...stats.openings.slice(0, 2),
                ...stats.openings.slice(Math.max(2, stats.openings.length - 2)),
              ].map((o, i) => (
                <div key={o.name}>
                  <span>
                    <small className="opening-rank">
                      {i === 0
                        ? "BEST"
                        : i >= 2 || (stats.openings.length === 2 && i === 1)
                          ? "NEEDS WORK"
                          : "ALSO PLAYED"}
                    </small>
                    <strong title={o.name}>
                      {o.eco} · {o.name}
                    </strong>
                    <small>
                      {o.total} {o.total === 1 ? "game" : "games"}
                    </small>
                  </span>
                  <b>{Math.round(o.rate)}%</b>
                  <b>{value(o.accuracy)}</b>
                </div>
              ))}
            </div>
          ) : (
            <Empty text="Your opening scores will appear after a game." />
          )}
          <small className="stats-footnote">
            Score = wins + ½ draws. Small samples are provisional.
          </small>
        </article>
        <article className="stats-card mistakes-card">
          <div className="stats-card-title">
            <h3>Ideas to revisit</h3>
            <Target size={18} />
          </div>
          <p>
            {scope === "you" ? "Your" : "All reviewed"} mistakes, blunders and
            missed chances.
          </p>
          <div className="stat-rows">
            {stats.mistakes.length ? (
              stats.mistakes.map((m) => (
                <div className="stat-row" key={m.tag}>
                  <span>
                    <strong>{m.label}</strong>
                    <small>
                      {m.count} {m.count === 1 ? "occurrence" : "occurrences"}
                    </small>
                  </span>
                  <button
                    className="practice-link"
                    aria-label={`Practice ${m.label}`}
                    onClick={() => onPractice(m.tag)}
                  >
                    Practice these
                    <ArrowUpRight size={15} />
                  </button>
                </div>
              ))
            ) : (
              <Empty text="No detected mistake patterns in these reviews yet." />
            )}
          </div>
        </article>
        <article className="stats-card">
          <div className="stats-card-title">
            <h3>Through the game</h3>
            <span className="stat-caption">Phase accuracy</span>
          </div>
          <p>
            {scope === "you" ? "Your moves" : "Both players’ moves"} · weighted
            by moves played.
          </p>
          <div className="phase-bars">
            {stats.phases.map((p) => (
              <div key={p.phase}>
                <span>
                  {p.phase}
                  <small>{p.count} moves</small>
                </span>
                <div className="mini-track">
                  <i style={{ width: `${p.accuracy || 0}%` }} />
                </div>
                <b>{value(p.accuracy)}</b>
              </div>
            ))}
          </div>
        </article>
      </div>
      <p className="stats-footer">
        <span className="status-dot" />
        Stored on this device. Imported games affect “All reviews”; personal
        results use games with a known player side.
      </p>
    </section>
  );
}
function Empty({
  text,
  action,
  onClick,
}: {
  text: string;
  action?: string;
  onClick?: () => void;
}) {
  return (
    <div className="stats-empty">
      <p>{text}</p>
      {action && (
        <button className="secondary" onClick={onClick}>
          {action}
          <ArrowUpRight size={16} />
        </button>
      )}
    </div>
  );
}
function RatingChart({ points }: { points: RatingPoint[] }) {
  if (!points.length)
    return (
      <Empty text="Review a game you played (vs a bot, or from your chess.com / Lichess account) to start your rating line." />
    );
  const values = points.flatMap((p) => [p.rating, p.average]);
  const lo = Math.floor((Math.min(...values) - 100) / 100) * 100,
    hi = Math.ceil((Math.max(...values) + 100) / 100) * 100;
  // Wide viewBox: this card spans the full grid, so text stays a normal size.
  const W = 1100,
    L = 56,
    R = W - 16;
  const x = (i: number) =>
      points.length === 1 ? W / 2 : L + (i / (points.length - 1)) * (R - L),
    y = (r: number) => 150 - ((r - lo) / Math.max(1, hi - lo)) * 130;
  const ticks = [lo, (lo + hi) / 2, hi];
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  return (
    <figure className="accuracy-chart rating-chart">
      <svg
        viewBox={`0 0 ${W} 180`}
        role="img"
        aria-label={`Estimated rating across ${points.length} games, latest ${points.at(-1)!.average}`}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={L}
              x2={R}
              y1={y(t)}
              y2={y(t)}
              stroke="var(--border)"
              strokeDasharray="4 4"
            />
            <text x={L - 10} y={y(t) + 4} textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {points.map((p, i) => (
          <circle
            key={i}
            cx={x(i)}
            cy={y(p.rating)}
            r="3.5"
            fill={
              p.score === 1
                ? "var(--class-best)"
                : p.score === 0
                  ? "var(--class-blunder)"
                  : "var(--text-faint)"
            }
            opacity="0.75"
          >
            <title>
              {day(p.date)} · vs {p.opponent} · {p.accuracy.toFixed(1)}% · est.{" "}
              {p.rating}
            </title>
          </circle>
        ))}
        <polyline
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          points={points.map((p, i) => `${x(i)},${y(p.average)}`).join(" ")}
        />
        <text x={x(points.length - 1)} y={y(points.at(-1)!.average) - 10} textAnchor="end" className="chart-callout">
          {points.at(-1)!.average}
        </text>
        <text x={L} y="174">
          {day(points[0].date)}
        </text>
        {points.length > 1 && (
          <text x={R} y="174" textAnchor="end">
            {day(points.at(-1)!.date)}
          </text>
        )}
      </svg>
      <figcaption>
        <span>
          <i style={{ background: "var(--accent)" }} />
          5-game average
        </span>
        <span>
          <i style={{ background: "var(--class-best)" }} />
          Win
        </span>
        <span>
          <i style={{ background: "var(--class-blunder)" }} />
          Loss
        </span>
      </figcaption>
    </figure>
  );
}
function AccuracyChart({
  points,
  all,
}: {
  points: AccuracyPoint[];
  all: boolean;
}) {
  const series = all
    ? [
        { key: "white" as const, name: "White", color: "var(--accent)" },
        { key: "black" as const, name: "Black", color: "var(--class-great)" },
      ]
    : [{ key: "you" as const, name: "Your accuracy", color: "var(--accent)" }];
  const x = (i: number) =>
      points.length === 1 ? 280 : 40 + (i / (points.length - 1)) * 500,
    y = (n: number) => 140 - n * 1.15;
  const label = (day: string) =>
    new Date(day + "T12:00:00").toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  if (!points.length)
    return (
      <Empty text="Finish a game and let the review complete to see your accuracy timeline." />
    );
  return (
    <figure className="accuracy-chart">
      <svg
        viewBox="0 0 560 175"
        role="img"
        aria-label="Daily average chess accuracy, from zero to one hundred"
      >
        <title>
          {points
            .map(
              (p) =>
                `${p.day}: ${all ? `White ${value(p.white)}, Black ${value(p.black)}` : value(p.you)}`,
            )
            .join("; ")}
        </title>
        {[0, 50, 100].map((n) => (
          <g key={n}>
            <line
              x1="40"
              x2="540"
              y1={y(n)}
              y2={y(n)}
              stroke="var(--border)"
              strokeDasharray="4 4"
            />
            <text x="28" y={y(n) + 4} textAnchor="end">
              {n}
            </text>
          </g>
        ))}
        {series.map((s) => (
          <g key={s.key}>
            <polyline
              fill="none"
              stroke={s.color}
              strokeWidth="2.5"
              strokeLinejoin="round"
              points={points
                .flatMap((p, i) =>
                  p[s.key] === null ? [] : [`${x(i)},${y(p[s.key]!)}`],
                )
                .join(" ")}
            />
            {points.map((p, i) =>
              p[s.key] === null ? null : (
                <circle
                  key={p.day}
                  cx={x(i)}
                  cy={y(p[s.key]!)}
                  r="4"
                  fill={s.color}
                  stroke="var(--surface)"
                  strokeWidth="2"
                >
                  <title>
                    {label(p.day)} · {s.name}: {value(p[s.key])} · {p.games}{" "}
                    games
                  </title>
                </circle>
              ),
            )}
          </g>
        ))}
        <text
          x={points.length === 1 ? 280 : 40}
          y="165"
          textAnchor={points.length === 1 ? "middle" : "start"}
        >
          {label(points[0].day)}
        </text>
        {points.length > 1 && (
          <text x="540" y="165" textAnchor="end">
            {label(points.at(-1)!.day)}
          </text>
        )}
      </svg>
      <figcaption>
        {series.map((s) => (
          <span key={s.key}>
            <i style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
