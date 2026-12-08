import { Chess } from "chess.js";
import { gunzipSync, strFromU8 } from "fflate";
import type { SavedGame } from "../game/history";
import { material } from "../game/chess";
export type Puzzle = {
  id: string;
  fen: string;
  line: string[];
  rating: number;
  themes: string[];
  source: "lichess" | "game";
  originUrl?: string;
  title?: string;
  explanation?: string;
};
export type PuzzleMode = "games" | "training" | "rush";
export type Attempt = {
  solvedAt?: string;
  date: string;
  id: string;
  themes: string[];
  correct: boolean;
  assisted: boolean;
  mode: PuzzleMode;
  rating: number;
};
export type Schedule = { due: number; interval: number; failures: number };
export type Progress = {
  rating: number;
  highScore: number;
  schedules: Record<string, Schedule>;
  attempts: Attempt[];
};
const KEY = "aftermove.puzzles.v1";
export const freshProgress = (): Progress => ({
  rating: 1500,
  highScore: 0,
  schedules: {},
  attempts: [],
});
export function loadProgress(): Progress {
  try {
    return {
      ...freshProgress(),
      ...JSON.parse(localStorage.getItem(KEY) || "{}"),
    };
  } catch {
    return freshProgress();
  }
}
export function saveProgress(value: Progress) {
  localStorage.setItem(KEY, JSON.stringify(value));
  window.dispatchEvent(new Event("aftermove-puzzles"));
}
export async function loadPuzzleBank(): Promise<Puzzle[]> {
  const r = await fetch(
    import.meta.env.BASE_URL + "data/lichess-puzzles.json.gz",
  );
  if (!r.ok) throw new Error("The puzzle pack could not be loaded. Try again.");
  const bytes = new Uint8Array(await r.arrayBuffer());
  return decodePuzzlePack(bytes);
}
/** Hosts may serve raw gzip or decompress it through Content-Encoding. */
export function decodePuzzlePack(bytes: Uint8Array): Puzzle[] {
  return JSON.parse(
    strFromU8(
      bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes,
    ),
  );
}
export function fromGames(games: SavedGame[]): Puzzle[] {
  return games.flatMap((g) =>
    (g.review?.moves || [])
      .filter((m) => ["Mistake", "Blunder", "Miss"].includes(m.classification))
      .flatMap((m) => {
        const chess = new Chess(m.fenBefore),
          line: string[] = [],
          initialMaterial = material(chess, m.color);
        for (const move of (m.pv[0] === m.best ? m.pv : [m.best]).slice(0, 5)) {
          try {
            chess.move(move);
            line.push(move);
          } catch {
            break;
          }
          if (
            chess.isGameOver() ||
            (line.length % 2 === 1 &&
              material(chess, m.color) >= initialMaterial + 2)
          )
            break;
        }
        // End after the solver's turn, never on an automatic reply.
        if (line.length % 2 === 0) line.pop();
        return line.length
          ? [
              {
                id: `game:${g.id}:${m.ply}`,
                fen: m.fenBefore,
                line,
                rating: 1500,
                themes: m.coach?.tags.length ? m.coach.tags : ["calculation"],
                source: "game" as const,
                title: `${g.headers.White || "White"} vs ${g.headers.Black || "Black"} · ${Math.ceil(m.ply / 2)}${m.color === "w" ? "." : "…"}`,
                explanation: m.coach?.idea || m.explanation,
              },
            ]
          : [];
      }),
  );
}
export function nextSchedule(
  previous: Schedule | undefined,
  correct: boolean,
  now: number,
): Schedule {
  const interval = correct
    ? Math.min(30, (previous?.interval || 0) < 1 ? 1 : previous!.interval * 3)
    : 0;
  return {
    interval,
    due: now + (correct ? interval * 86400000 : 5 * 60000),
    failures: (previous?.failures || 0) + (correct ? 0 : 1),
  };
}
export function recordAttempt(
  progress: Progress,
  puzzle: Puzzle,
  correct: boolean,
  assisted: boolean,
  mode: PuzzleMode,
  now = Date.now(),
): Progress {
  const expected = 1 / (1 + 10 ** ((puzzle.rating - progress.rating) / 400));
  return {
    ...progress,
    rating:
      mode === "training" && !assisted
        ? Math.max(
            100,
            Math.round(progress.rating + 32 * ((correct ? 1 : 0) - expected)),
          )
        : progress.rating,
    schedules: {
      ...progress.schedules,
      [puzzle.id]: nextSchedule(
        progress.schedules[puzzle.id],
        correct && !assisted,
        now,
      ),
    },
    attempts: [
      ...progress.attempts,
      {
        date: new Date(now).toISOString(),
        id: puzzle.id,
        themes: puzzle.themes,
        correct,
        assisted,
        mode,
        rating: puzzle.rating,
      },
    ].slice(-10000),
  };
}
export function isCorrectMove(
  fen: string,
  move: string,
  expected: string,
): boolean {
  try {
    const game = new Chess(fen);
    game.move(move);
    return move === expected || game.isCheckmate();
  } catch {
    return false;
  }
}
export function markSolved(
  progress: Progress,
  id: string,
  now = Date.now(),
): Progress {
  const index = progress.attempts.map((a) => a.id).lastIndexOf(id);
  if (index < 0) return progress;
  return {
    ...progress,
    attempts: progress.attempts.map((a, i) =>
      i === index ? { ...a, solvedAt: new Date(now).toISOString() } : a,
    ),
  };
}
export function rushOver(deadline: number, strikes: number, now = Date.now()) {
  return now >= deadline || strikes >= 3;
}
export const themeName = (s: string) =>
  s
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase())
    .replace("In2", "in 2")
    .replace("In3", "in 3");
