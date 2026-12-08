import { formatScore } from "../engine/protocol";
import type { Score } from "../engine/protocol";
export function EvalBar({
  score,
  flipped = false,
}: {
  score?: Score;
  flipped?: boolean;
}) {
  const white = score
    ? score.mate !== undefined
      ? score.cp > 0
        ? 100
        : 0
      : Math.max(4, Math.min(96, 50 + 46 * Math.tanh(score.cp / 500)))
    : 50;
  const whiteAhead = !score || score.cp >= 0;
  return (
    <div
      className={`eval-bar ${flipped ? "flipped" : ""} ${whiteAhead ? "white-ahead" : "black-ahead"}`}
      title="Evaluation from White’s perspective"
      aria-label={`White evaluation ${formatScore(score)}`}
    >
      <div className="eval-fill" style={{ height: `${white}%` }} />
      <strong>{formatScore(score).replace(/^\+/, "")}</strong>
    </div>
  );
}
