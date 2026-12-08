import { profileComponent } from "../dev/Profiler";
import { useId, useState } from "react";
import type { MouseEvent } from "react";
import type { Review } from "../review/review";
import { formatScore } from "../engine/protocol";
import { classColor } from "./ClassificationBadge";
import { phaseOf } from "../review/summary";
function EvalGraphView({
  review,
  ply,
  onSelect,
  plies,
}: {
  review: Review;
  ply: number;
  onSelect: (ply: number) => void;
  /** Full game length, so a review that is still running fills in left to right. */
  plies?: number;
}) {
  const [hover, setHover] = useState<number | null>(null),
    id = useId().replace(/:/g, "");
  const known = review.positions.length - 1;
  const width = 800,
    height = 144,
    pad = 20,
    total = Math.max(known, plies ?? known);
  const x = (i: number) => pad + (i / Math.max(1, total)) * (width - pad * 2),
    y = (cp: number) =>
      height / 2 -
      (Math.max(-1000, Math.min(1000, cp)) / 1000) * (height / 2 - pad);
  const path = review.positions
    .map((s, i) => `${i ? "L" : "M"}${x(i)},${y(s.cp)}`)
    .join(" ");
  const point = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.max(
      0,
      Math.min(
        total,
        Math.round(
          ((((e.clientX - r.left) / r.width) * width - pad) /
            (width - 2 * pad)) *
            total,
        ),
      ),
    );
  };
  const hovered = hover === null ? null : review.moves[hover - 1];
  return (
    <div className="eval-graph">
      <div className="graph-heading">
        <span>Evaluation</span>
        <span>White perspective · ±10</span>
      </div>
      <div className="graph-plot">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        role="slider"
        aria-label="Game evaluation graph"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={Math.max(0, ply)}
        aria-valuetext={
          ply > 0
            ? review.positions[ply]
              ? `${review.moves[ply - 1]?.san}, ${formatScore(review.positions[ply])}`
              : "Still analyzing"
            : "Starting position"
        }
        tabIndex={0}
        onMouseMove={(e) => setHover(Math.min(point(e), known))}
        onMouseLeave={() => setHover(null)}
        onClick={(e) => onSelect(Math.min(point(e), total))}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            e.stopPropagation();
            onSelect(
              Math.max(
                0,
                Math.min(total, ply + (e.key === "ArrowRight" ? 1 : -1)),
              ),
            );
          }
        }}
      >
        <defs>
          <clipPath id={`${id}-graph-clip`}>
            <rect x="0" y="0" width={width} height={height} rx="8" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${id}-graph-clip)`}>
          <rect width={width} height={height} fill="var(--graph-dark)" />
          <path
            d={`M0,0 L${x(known)},0 ${review.positions
              .slice()
              .reverse()
              .map((s, i) => `L${x(known - i)},${y(s.cp)}`)
              .join(" ")} L0,${y(review.positions[0].cp)} Z`}
            fill="var(--graph-white)"
          />
          {known < total && (
            <rect
              className="graph-pending"
              x={x(known)}
              y="0"
              width={width - x(known)}
              height={height}
            />
          )}
          <line
            x1="0"
            x2={width}
            y1={height / 2}
            y2={height / 2}
            stroke="var(--graph-zero)"
            strokeWidth="1.5"
            strokeDasharray="5 5"
          />
          <path
            d={path}
            fill="none"
            stroke="var(--graph-line)"
            strokeWidth="2"
          />
          {ply >= 0 && (
            <line
              x1={x(ply)}
              x2={x(ply)}
              y1="0"
              y2={height}
              stroke="var(--accent)"
              strokeWidth="2.5"
            />
          )}
          {hover !== null && (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1="0"
              y2={height}
              stroke="var(--accent)"
              strokeDasharray="3 4"
            />
          )}
        </g>
      </svg>
      {/* Markers live outside the stretched SVG so they stay round. */}
      <div className="graph-marks" aria-hidden="true">
        {review.moves
          .filter((m) =>
            ["Brilliant", "Great", "Mistake", "Miss", "Blunder"].includes(
              m.classification,
            ),
          )
          .map((m) => (
            <i
              key={m.ply}
              className="graph-dot"
              title={`${Math.ceil(m.ply / 2)}${m.color === "w" ? "." : "…"} ${m.san} · ${formatScore(m.after)}`}
              style={{
                left: `${(x(m.ply) / width) * 100}%`,
                top: `${(y(m.after.cp) / height) * 100}%`,
                background: classColor(m.classification),
              }}
            />
          ))}
        {phaseStarts(review).map((p) => (
          <span
            key={p.phase}
            className="graph-phase"
            style={{ left: `${(x(p.ply - 1) / width) * 100}%` }}
          >
            {p.phase}
          </span>
        ))}
        {ply >= 0 && review.positions[ply] && (
          <i
            className="graph-now"
            style={{
              left: `${(x(ply) / width) * 100}%`,
              top: `${(y(review.positions[ply].cp) / height) * 100}%`,
            }}
          />
        )}
      </div>
      </div>
      {hover !== null && (
        <div
          className="graph-tooltip"
          style={{
            left: `${Math.max(22, Math.min(78, (hover / Math.max(1, total)) * 100))}%`,
          }}
        >
          {hovered
            ? `${Math.ceil(hovered.ply / 2)}${hovered.color === "w" ? "." : "…"} ${hovered.san}`
            : "Start"}{" "}
          <strong>{formatScore(review.positions[hover])}</strong>
        </div>
      )}
    </div>
  );
}

/** Where the middlegame and endgame begin, for the dividers on the graph. */
const phaseCache = new WeakMap<Review, { phase: string; ply: number }[]>();
function phaseStarts(review: Review) {
  const hit = phaseCache.get(review);
  if (hit) return hit;
  const starts: { phase: string; ply: number }[] = [];
  let last = "opening";
  for (const m of review.moves) {
    const p = phaseOf(m);
    if (p !== last && (p === "middlegame" || p === "endgame") && !starts.some((s) => s.phase === p)) {
      starts.push({ phase: p === "middlegame" ? "Middlegame" : "Endgame", ply: m.ply });
      last = p;
    }
  }
  phaseCache.set(review, starts);
  return starts;
}

export const EvalGraph = profileComponent("EvalGraph", EvalGraphView);
