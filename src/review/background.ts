import { EnginePool } from "../engine/pool";
import { loadHistory, saveGame, type SavedGame } from "../game/history";
import { reviewGame, REVIEW_BUDGET_MS, REVIEW_DEPTH, type Review, type Progress } from "./review";
import { spendReview } from "../plan/plan";
export type ReviewJob = {
  progress: Progress | null;
  review?: Review;
  /** Moves labelled so far while the review is still running. */
  partial?: Review;
  error?: string;
  cancel: () => void;
};
const jobs = new Map<string, ReviewJob>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());
export const getReviewJob = (id?: string) => (id ? jobs.get(id) : undefined);
export function subscribeReviewJobs(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
/** Reviews a finished game in the background. Free accounts get one full review
    a day, so later games wait until they are opened (and unlocked). */
export function queueGameReview(game: SavedGame): ReviewJob | undefined {
  const existing = jobs.get(game.id);
  if (existing) return existing;
  if (!spendReview(game.id)) return undefined;
  const engine = new EnginePool(),
    controller = new AbortController();
  const job: ReviewJob = {
    progress: { done: 0, total: game.moves.length + 1, cached: 0 },
    cancel: () => {
      controller.abort();
      engine.stop();
      job.progress = null;
      notify();
    },
  };
  jobs.set(game.id, job);
  notify();
  void reviewGame(
    game,
    REVIEW_DEPTH,
    engine,
    (p) => {
      job.progress = p;
      notify();
    },
    controller.signal,
    (partial) => {
      job.partial = partial;
      notify();
    },
    REVIEW_BUDGET_MS,
  )
    .then((review) => {
      if (controller.signal.aborted) return;
      job.review = review;
      job.progress = null;
      // Do not resurrect a game removed from History while its review was running.
      const current = loadHistory().find((g) => g.id === game.id);
      if (current)
        try {
          saveGame({ ...current, accuracy: review.accuracy, review });
        } catch {
          job.error = "Review is ready, but browser storage is full.";
        }
    })
    .catch((error) => {
      if (error.name !== "AbortError") job.error = error.message;
      job.progress = null;
    })
    .finally(() => {
      engine.dispose();
      notify();
    });
  return job;
}
