import { expect, it, vi } from "vitest";
import { reviewGame } from "./review";
import { importGame } from "../game/chess";
import type { Engine } from "../engine/Engine";
it("reviews every position, handles terminal mate, and reports progress", async () => {
  const data = importGame("1. f3 e5 2. g4 Qh4# 0-1"),
    progress = vi.fn();
  let count = 0;
  const best = ["e2e4", "e7e5", "g2g3", "d8h4"];
  const fake = {
    analyze: vi.fn(async (fen: string) => {
      const i = count++;
      return {
        fen,
        bestmove: best[i],
        depth: 8,
        lines: [
          {
            depth: 8,
            multiPv: 1,
            score: {
              cp: [20, -40, -40, -100000][i],
              ...(i === 3 ? { mate: -1 } : {}),
            },
            pv: [best[i]],
          },
        ],
      };
    }),
  } as unknown as Engine;
  const result = await reviewGame(
    data,
    8,
    fake,
    progress,
    new AbortController().signal,
  );
  expect(fake.analyze).toHaveBeenCalledTimes(4);
  expect(result.moves).toHaveLength(4);
  expect(result.positions[4]).toEqual({ cp: -100000, mate: 0 });
  expect(result.moves[2].classification).toBe("Blunder");
  expect(result.accuracy.w).toBeLessThan(result.accuracy.b);
  expect(progress).toHaveBeenLastCalledWith({
    done: 5,
    total: 5,
    cached: 0,
    stage: "labels",
  });
});
it("honors cancellation before launching any search", async () => {
  const c = new AbortController();
  c.abort();
  const fake = { analyze: vi.fn() } as unknown as Engine;
  await expect(
    reviewGame(importGame("1. e4 *"), 8, fake, () => {}, c.signal),
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(fake.analyze).not.toHaveBeenCalled();
});
