import { profileComponent } from "../dev/Profiler";
import type { CSSProperties } from "react";
import {
  ArrowRight,
  Play,
  RotateCcw,
  Share2,
  Square,
  Swords,
  X,
  Crown,
  Search,
} from "lucide-react";
import type { Review, ReviewedMove, Progress } from "../review/review";
import { PHASES, phaseAccuracy, estimatedRating } from "../review/summary";
import { formatScore } from "../engine/protocol";
import { DogCoach, replySan, verb } from "./DogCoach";
import { GameSummary } from "./GameSummary";
import { AccuracyRing } from "./AccuracyRing";
import {
  CLASS_ORDER,
  ClassificationBadge,
  classColor,
} from "./ClassificationBadge";
import { playerName } from "./PlayerBar";
import { LabelDebug } from "./LabelDebug";
import { isOwnName } from "../game/online";
import { MOTIF_LABELS } from "../review/templates";
type Props = {
  review: Review | null;
  progress: Progress | null;
  depth: number;
  setDepth: (n: number) => void;
  onRun: () => void;
  onCancel: () => void;
  current?: ReviewedMove;
  /** Selected main-line ply (0 = start position). */
  ply: number;
  onBest: () => void;
  onThreat: () => void;
  onStopPlayback: () => void;
  playing: boolean;
  onRetry: () => void;
  onStart: () => void;
  onLearn: () => void;
  onShare?: (move: ReviewedMove) => void;
  /** Jump to a move from the summary's key moments. */
  onJump?: (ply: number) => void;
  /** Puzzles for one tactical pattern from the coach report. */
  onPractice?: (motif: string) => void;
  /** Free plan: today's review is used up. */
  locked?: boolean;
  onPlans?: () => void;
  /** Open the "Search player" picker to review someone's chess.com game. */
  onSearchPlayer?: () => void;
  retryMessage: string;
  whiteName?: string;
  blackName?: string;
  result?: string;
};
const BAD = ["Inaccuracy", "Mistake", "Miss", "Blunder"];

/** The selected move: verdict, explanation, what it cost and what was better. */
function MoveCard({
  move,
  mover,
  playing,
  onBest,
  onThreat,
  onStopPlayback,
  onRetry,
  onShare,
  retryMessage,
}: {
  move: ReviewedMove;
  mover: string;
  playing: boolean;
  onBest: () => void;
  onThreat: () => void;
  onStopPlayback: () => void;
  onRetry: () => void;
  onShare?: (move: ReviewedMove) => void;
  retryMessage: string;
}) {
  const bad = BAD.includes(move.classification);
  const reply = replySan(move);
  const before = Math.round(move.winBefore),
    after = Math.round(move.winAfter),
    delta = after - before;
  const explain = move.coach?.text || move.explanation;
  return (
    <div
      className={`rv-move ${bad ? "is-bad" : ""}`}
      style={{ "--tone": classColor(move.classification) } as CSSProperties}
      key={move.ply}
    >
      <div className="rv-move-head">
        <ClassificationBadge value={move.classification} />
        <div className="rv-move-title">
          <small>
            {Math.ceil(move.ply / 2)}
            {move.color === "w" ? "." : "…"} {mover}
          </small>
          <strong>
            {move.san} <span>{verb[move.classification]}</span>
          </strong>
        </div>
        <span className="rv-eval-chip" title="Evaluation after this move">
          {formatScore(move.after)}
        </span>
      </div>
      {explain && <p className="rv-explain">{explain}</p>}
      {move.coach?.idea && move.coach.idea !== explain && (
        <p className="rv-idea">
          <b>Idea</b> {move.coach.idea}
        </p>
      )}
      {!!move.coach?.tags.filter((t) => t !== "defense").length && (
        <div className="rv-tags">
          {move.coach.tags
            .filter((t) => t !== "defense")
            .map((t) => (
              <span key={t}>{MOTIF_LABELS[t]}</span>
            ))}
        </div>
      )}
      <div className="rv-win" title={`${mover}'s winning chance`}>
        <div className="rv-win-label">
          <span>Win chance</span>
          <b>
            {before}% → {after}%
            {delta !== 0 && (
              <em className={delta < 0 ? "down" : "up"}>
                {delta > 0 ? "+" : "−"}
                {Math.abs(delta)}
              </em>
            )}
          </b>
        </div>
        <div className="rv-win-bar">
          <i className="was" style={{ width: `${before}%` }} />
          <i className="now" style={{ width: `${after}%` }} />
        </div>
      </div>
      {move.uci !== move.best && (
        <div className="rv-compare">
          <div className="rv-played">
            <small>Played</small>
            <strong>{move.san}</strong>
          </div>
          <ArrowRight size={16} aria-hidden="true" />
          <button
            className="rv-best"
            disabled={playing}
            onClick={onBest}
            title="Play the best line on the board"
          >
            <small>Best</small>
            <strong>{move.bestSan}</strong>
            <em>{formatScore(move.before)}</em>
          </button>
        </div>
      )}
      {reply && (
        <div className="rv-threat">
          <Swords size={15} aria-hidden="true" />
          <span>
            Their best answer is <b>{reply}</b>
          </span>
        </div>
      )}
      <div className="rv-actions">
        {playing ? (
          <button className="rv-pill" onClick={onStopPlayback}>
            <Square size={13} /> Stop
          </button>
        ) : (
          <>
            <button className="rv-pill primary-pill" onClick={onBest}>
              <Play size={13} /> Best line
            </button>
            {bad && !!move.reply?.length && (
              <button className="rv-pill danger-pill" onClick={onThreat}>
                <Play size={13} /> Why bad?
              </button>
            )}
          </>
        )}
        <button className="rv-pill" onClick={onRetry}>
          <RotateCcw size={13} /> Retry
        </button>
        {onShare && (
          <button
            className="rv-pill icon-only"
            aria-label="Share this move"
            title="Share"
            onClick={() => onShare(move)}
          >
            <Share2 size={13} />
          </button>
        )}
      </div>
      {retryMessage && (
        <div className="retry-message" role="status">
          {retryMessage}
        </div>
      )}
    </div>
  );
}
function ReviewPanelView({
  review,
  progress,
  depth,
  setDepth,
  onRun,
  onCancel,
  current,
  ply,
  onBest,
  onThreat,
  onStopPlayback,
  playing,
  onRetry,
  onStart,
  onLearn,
  onShare,
  onJump,
  onPractice,
  locked,
  onPlans,
  onSearchPlayer,
  retryMessage,
  whiteName,
  blackName,
  result,
}: Props) {
  if (locked && !review && !progress)
    return (
      <div className="review-intro review-locked">
        <span className="rl-icon">
          <Crown size={26} />
        </span>
        <h2>You've used today's free review</h2>
        <p>
          The free plan includes one full game review a day. Get Pro for unlimited reviews, or come
          back tomorrow.
        </p>
        <button className="primary full" onClick={onPlans}>
          <Crown size={16} /> See Pro
        </button>
        <small>Games you already reviewed stay open for free, and the Analysis board is always free.</small>
      </div>
    );
  if (progress && !review)
    return (
      <div className="review-progress">
        <div className="label-line">
          <strong>Analyzing game</strong>
          <button
            className="icon-button"
            aria-label="Cancel review"
            onClick={onCancel}
          >
            <X size={16} />
          </button>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-label="Game review progress"
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.done}
        >
          <i style={{ width: `${(progress.done / progress.total) * 100}%` }} />
        </div>
        <p>
          {progress.done} / {progress.total} positions{" "}
          <span>Depth {depth}</span>
        </p>
        <small>Moves appear in the review as soon as they are analyzed.</small>
      </div>
    );
  if (!review)
    return (
      <div className="review-intro">
        <h2>Review your game</h2>
        <p>Analyze accuracy and key moments with Stockfish.</p>
        <label>
          Review depth
          <select
            aria-label="Review depth"
            value={depth}
            onChange={(e) => setDepth(+e.target.value)}
          >
            {[12, 16, 18, 21].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <button className="primary full" onClick={onRun}>
          Review this game
          <ArrowRight size={16} />
        </button>
        {onSearchPlayer && (
          <button className="secondary full review-find" onClick={onSearchPlayer}>
            <Search size={16} /> Search player
          </button>
        )}
        <small>
          Stockfish 19 searches each position up to the chosen depth and
          finishes the whole game in about 10 seconds. Your game stays on this
          device.
        </small>
      </div>
    );
  const name = (c: "w" | "b") =>
    playerName(c === "w" ? whiteName : blackName, c === "w" ? "White" : "Black");
  const live = !!progress || !!review.partial;
  const side =
    whiteName === "You" || isOwnName(whiteName)
      ? "w"
      : blackName === "You" || isOwnName(blackName)
        ? "b"
        : undefined;
  const pending = ply > 0 && !current;
  return (
    <div className="review-section calm">
      {progress && (
        <div className="live-review" role="status">
          <div className="live-review-line">
            <span>
              <i className="status-dot pulse" />
              Reviewing · {Math.max(0, progress.done - 1)} / {progress.total - 1}{" "}
              moves
            </span>
            <button
              className="icon-button"
              aria-label="Cancel review"
              onClick={onCancel}
            >
              <X size={14} />
            </button>
          </div>
          <div className="progress-track slim" aria-hidden="true">
            <i
              style={{ width: `${(progress.done / progress.total) * 100}%` }}
            />
          </div>
        </div>
      )}
      {import.meta.env.DEV && <LabelDebug move={current} />}
      {ply <= 0 && !live ? (
        <>
          <GameSummary
            review={review}
            names={{ w: name("w"), b: name("b") }}
            side={side}
            result={result}
            onStart={onStart}
            onLearn={onLearn}
            onShare={onShare}
            onJump={onJump}
            onPractice={onPractice}
          />
          {onSearchPlayer && (
            <button className="secondary full review-find" onClick={onSearchPlayer}>
              <Search size={16} /> Search player to review another game
            </button>
          )}
        </>
      ) : (
        <>
          {current && !pending ? (
            <MoveCard
              move={current}
              mover={name(current.color)}
              playing={playing}
              onBest={onBest}
              onThreat={onThreat}
              onStopPlayback={onStopPlayback}
              onRetry={onRetry}
              onShare={onShare}
              retryMessage={retryMessage}
            />
          ) : (
            <div className="move-insight">
              <DogCoach
                move={current}
                pending={pending}
                message={
                  ply <= 0
                    ? "Analysing your game. Moves are labelled as they finish; you can start stepping through now."
                    : undefined
                }
              />
            </div>
          )}
          <div className="rv-acc" aria-label="Accuracy">
            {(["w", "b"] as const).map((c) => (
              <div
                key={c}
                className={`rv-acc-card ${current?.color === c ? "is-mover" : ""}`}
              >
                <AccuracyRing value={review.accuracy[c]} size={46} />
                <div>
                  <span className="rv-acc-name" title={name(c)}>
                    <i
                      className={`color-chip ${c === "w" ? "white" : "black"}`}
                    />
                    {name(c)}
                  </span>
                  <em
                    title="Rough estimate from this game's accuracy, not an official rating"
                  >
                    Est. rating <b>{estimatedRating(review.accuracy[c])}</b>
                  </em>
                </div>
                <span className="sr-only">
                  {review.accuracy[c].toFixed(1)}% accuracy
                </span>
              </div>
            ))}
          </div>
        </>
      )}
      {!live && (
        <details className="quality-summary calm-details">
          <summary>Details</summary>
          <div className="summary-popover">
            <div className="phase-summary">
              <strong>Accuracy by phase</strong>
              <table>
                <thead>
                  <tr>
                    <th>Phase</th>
                    <th>White</th>
                    <th>Black</th>
                  </tr>
                </thead>
                <tbody>
                  {PHASES.map((phase) => (
                    <tr key={phase}>
                      <th>{phase}</th>
                      {(["w", "b"] as const).map((c) => {
                        const p = phaseAccuracy(review, c)[phase];
                        return (
                          <td
                            key={c}
                            title={
                              p ? p.count + " moves" : "No moves in this phase"
                            }
                          >
                            {p ? p.accuracy.toFixed(1) + "%" : "—"}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <table
              className="classification-table"
              aria-label="Move classification counts"
            >
              <thead>
                <tr>
                  <th scope="col">White</th>
                  <th scope="col">Move quality</th>
                  <th scope="col">Black</th>
                </tr>
              </thead>
              <tbody>
                {CLASS_ORDER.map((value) => {
                  const w = review.moves.filter(
                      (m) => m.color === "w" && m.classification === value,
                    ).length,
                    b = review.moves.filter(
                      (m) => m.color === "b" && m.classification === value,
                    ).length;
                  return (
                    <tr
                      key={value}
                      className={w === 0 && b === 0 ? "empty" : ""}
                    >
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
          </div>
          <div className="review-meta">
            <span>
              {review.reached && review.reached < review.depth
                ? `Stockfish 19 · depth ${review.reached} (up to ${review.depth})`
                : `Stockfish 19 · depth ${review.depth}`}
            </span>
            <button title="Analyze this game again" onClick={onRun}>
              Review again
            </button>
          </div>
        </details>
      )}
    </div>
  );
}

export const ReviewPanel = profileComponent("ReviewPanel", ReviewPanelView);
