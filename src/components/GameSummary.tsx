import { ArrowRight, BookOpen, CircleAlert, CircleCheck, CircleX, Puzzle, Share2, Sparkles, Target } from "lucide-react";
import { gameReport, type Grade } from "../review/report";
import type { Review, ReviewedMove } from "../review/review";
import type { Classification } from "../review/config";
import { estimatedRating, turningPoints } from "../review/summary";
import { ClassificationBadge } from "./ClassificationBadge";
import { AccuracyRing } from "./AccuracyRing";

const ROWS: Classification[] = [
  "Brilliant",
  "Great",
  "Best",
  "Excellent",
  "Good",
  "Book",
  "Inaccuracy",
  "Mistake",
  "Miss",
  "Blunder",
];
const MISTAKES: Classification[] = ["Mistake", "Miss", "Blunder"];

/** chess.com-style end-of-review card, shown before stepping through moves. */
export function GameSummary({
  review,
  names,
  side,
  result,
  onStart,
  onLearn,
  onShare,
  onJump,
  onPractice,
}: {
  review: Review;
  names: { w: string; b: string };
  /** The player being coached; otherwise the one who played worse. */
  side?: "w" | "b";
  result?: string;
  onStart: () => void;
  onLearn: () => void;
  onShare?: (move: ReviewedMove) => void;
  /** Jump straight to a move (key moments). */
  onJump?: (ply: number) => void;
  /** Open puzzles for one tactical pattern. */
  onPractice?: (motif: string) => void;
}) {
  const moments = turningPoints(review);
  const who: "w" | "b" =
    side ?? (review.accuracy.w <= review.accuracy.b ? "w" : "b");
  const count = (c: "w" | "b", value: Classification) =>
    review.moves.filter((m) => m.color === c && m.classification === value)
      .length;
  const mistakes = review.moves.filter(
    (m) => m.color === who && MISTAKES.includes(m.classification),
  ).length;
  const own = review.moves.filter((m) => m.color === who);
  const rank: Partial<Record<Classification, number>> = { Brilliant: 3, Great: 2, Best: 1 };
  const bestMove = [...own]
    .filter((m) => rank[m.classification])
    .sort(
      (a, b) =>
        rank[b.classification]! - rank[a.classification]! ||
        b.winAfter - b.winBefore - (a.winAfter - a.winBefore),
    )[0];
  const worstMove = [...own]
    .filter((m) => MISTAKES.includes(m.classification))
    .sort((a, b) => b.loss - a.loss)[0];
  const report = gameReport(review, who, side ? undefined : names[who]);
  const verdict =
    result === "1-0"
      ? `${names.w} won`
      : result === "0-1"
        ? `${names.b} won`
        : result === "1/2-1/2"
          ? "Draw"
          : "Game review";
  return (
    <section className="game-summary" aria-label="Game summary">
      <h3 className="summary-verdict">{verdict}</h3>
      <div className="summary-players">
        {(["w", "b"] as const).map((c) => (
          <div key={c} className={c === who ? "focus" : ""}>
            <span className="summary-name">
              <i className={`color-chip ${c === "w" ? "white" : "black"}`} />
              {names[c]}
            </span>
            <AccuracyRing value={review.accuracy[c]} size={70} />
            <span className="sr-only">
              {review.accuracy[c].toFixed(1)}% accuracy
            </span>
            <small className="summary-rating">
              Est. rating <b>{estimatedRating(review.accuracy[c])}</b>
            </small>
          </div>
        ))}
      </div>
      <div className="coach-report" aria-label="Coach report">
        <div className="cr-head">
          <Sparkles size={16} aria-hidden="true" />
          <span>Coach report{side ? "" : ` · ${names[who]}`}</span>
        </div>
        <p className="cr-headline">{report.headline}</p>
        {report.phases.length > 0 && (
          <div className="cr-phases">
            {report.phases.map((p) => (
              <div key={p.phase} className={`cr-phase grade-${p.grade}`} title={`${p.moves} moves`}>
                <GradeIcon grade={p.grade} />
                <span>{p.phase[0].toUpperCase() + p.phase.slice(1)}</span>
                <b>{p.accuracy.toFixed(0)}%</b>
              </div>
            ))}
          </div>
        )}
        <div className="cr-facts">
          {report.topMatch.of > 0 && (
            <span>
              <Target size={14} aria-hidden="true" /> Top engine move{" "}
              <b>
                {report.topMatch.found} of {report.topMatch.of}
              </b>
            </span>
          )}
          {report.bookUntil > 0 && (
            <span>
              <BookOpen size={14} aria-hidden="true" /> In book until move{" "}
              <b>{Math.ceil(report.bookUntil / 2)}</b>
            </span>
          )}
        </div>
      </div>
      <table className="summary-counts" aria-label="Move quality">
        <tbody>
          {ROWS.map((value) => {
            const w = count("w", value),
              b = count("b", value);
            if (!w && !b && !["Brilliant", "Great", "Best", "Mistake", "Blunder"].includes(value))
              return null;
            return (
              <tr key={value} className={!w && !b ? "empty" : ""}>
                <td>{w}</td>
                <th scope="row">
                  <ClassificationBadge value={value} size="tiny" />
                  <span>{value}</span>
                </th>
                <td>{b}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {onJump && moments.length > 0 && (
        <div className="summary-moments">
          <h4>Key moments</h4>
          {moments.map((m) => {
            const swing = Math.round(m.winAfter - m.winBefore);
            return (
              <button key={m.ply} onClick={() => onJump(m.ply)} className={swing < 0 ? "down" : "up"}>
                <ClassificationBadge value={m.classification} size="small" />
                <span className="moment-text">
                  <b>
                    {Math.ceil(m.ply / 2)}
                    {m.color === "w" ? "." : "…"} {m.san}
                  </b>
                  <small>
                    {names[m.color]} · {m.classification.toLowerCase()}
                  </small>
                </span>
                {Math.abs(swing) >= 2 ? (
                  <em>
                    {swing >= 0 ? "+" : "−"}
                    {Math.abs(swing)}%
                  </em>
                ) : (
                  <em className="flat" />
                )}
                <ArrowRight size={15} />
              </button>
            );
          })}
        </div>
      )}
      {report.focus.length > 0 && (
        <div className="cr-focus">
          <h4>What to work on</h4>
          {report.focus.map((f) => (
            <div key={f.motif} className="cr-focus-row">
              <span className="cr-focus-label">
                <b>{f.label}</b>
                <small>
                  {f.count} {f.count === 1 ? "time" : "times"} in this game
                </small>
              </span>
              {onJump && (
                <button className="rv-pill" onClick={() => onJump(f.plies[0])}>
                  Show
                </button>
              )}
              {onPractice && (
                <button className="rv-pill primary-pill" onClick={() => onPractice(f.motif)}>
                  <Puzzle size={13} /> Practice
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <button className="primary full" onClick={onStart}>
        Start review
        <ArrowRight size={16} />
      </button>
      {mistakes > 0 && (
        <button className="secondary full" onClick={onLearn}>
          <Puzzle size={16} />
          Learn from {mistakes} {mistakes === 1 ? "mistake" : "mistakes"}
        </button>
      )}
      {onShare && (bestMove || worstMove) && (
        <div className="share-row">
          {bestMove && (
            <button className="text-button" onClick={() => onShare(bestMove)}>
              <Share2 size={14} /> Share best move ({bestMove.san})
            </button>
          )}
          {worstMove && (
            <button className="text-button" onClick={() => onShare(worstMove)}>
              <Share2 size={14} /> Share worst blunder ({worstMove.san})
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function GradeIcon({ grade }: { grade: Grade }) {
  if (grade === "excellent" || grade === "good") return <CircleCheck size={16} aria-label={grade} />;
  if (grade === "ok") return <CircleAlert size={16} aria-label="okay" />;
  return <CircleX size={16} aria-label="poor" />;
}