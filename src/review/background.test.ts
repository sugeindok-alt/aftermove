import { it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  resolve: undefined as undefined | ((r: unknown) => void),
  saved: vi.fn(),
  dispose: vi.fn(),
  record: { id: "background-test", initialFen: "", moves: ["e4"], headers: {} },
}));
vi.mock("../engine/Engine", () => ({
  Engine: class {
    dispose = mocks.dispose;
    stop = vi.fn();
  },
}));
vi.mock("./review", () => ({
  REVIEW_DEPTH: 21,
  REVIEW_BUDGET_MS: 10_000,
  reviewGame: vi.fn(
    () =>
      new Promise((r) => {
        mocks.resolve = r;
      }),
  ),
}));
vi.mock("../game/history", () => ({
  loadHistory: () => [mocks.record],
  saveGame: mocks.saved,
}));
import {
  queueGameReview,
  getReviewJob,
  subscribeReviewJobs,
} from "./background";
import type { SavedGame } from "../game/history";
it("coalesces review requests and publishes the completed result to open pages", async () => {
  const listener = vi.fn(),
    unsubscribe = subscribeReviewJobs(listener);
  const job = queueGameReview(mocks.record as SavedGame)!;
  expect(queueGameReview(mocks.record as SavedGame)).toBe(job);
  expect(job.progress?.total).toBe(2);
  const review = { version: 2, moves: [], accuracy: { w: 91, b: 89 } };
  mocks.resolve!(review);
  await vi.waitFor(() =>
    expect(getReviewJob("background-test")?.review).toBe(review),
  );
  expect(mocks.saved).toHaveBeenCalledWith(
    expect.objectContaining({ review, accuracy: review.accuracy }),
  );
  expect(mocks.dispose).toHaveBeenCalled();
  expect(listener).toHaveBeenCalled();
  unsubscribe();
});
