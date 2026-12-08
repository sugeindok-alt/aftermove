import type { Review } from "../review/review";
import { keyMoments } from "../review/summary";
import { ClassificationBadge } from "./ClassificationBadge";
export function KeyMoments({
  review,
  onSelect,
}: {
  review: Review;
  onSelect: (ply: number) => void;
}) {
  return (
    <section className="key-moments" aria-label="Key moments">
      <div className="section-title">
        <span>Key moments</span>
        <span>Biggest swings</span>
      </div>
      <div className="moment-cards">
        {keyMoments(review).map((m) => (
          <button
            key={m.ply}
            onClick={() => onSelect(m.ply)}
            title={m.coach?.text || m.explanation}
          >
            <span>
              <ClassificationBadge value={m.classification} size="tiny" />
              <strong>
                {Math.ceil(m.ply / 2)}
                {m.color === "w" ? "." : "…"} {m.san}
              </strong>
            </span>
            <small>{m.coach?.text || m.explanation}</small>
          </button>
        ))}
      </div>
    </section>
  );
}
