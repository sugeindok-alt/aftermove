import { Chess } from "chess.js";
import type { Engine } from "../engine/Engine";
import type { Analysis } from "../engine/Engine";
import type { Score } from "../engine/protocol";

import { uci } from "../game/chess";
import { currentFlavor } from "../engine/strength";
import type { GameData } from "../game/chess";
import { winningChance, moveAccuracy, gameAccuracy } from "./math";
import {
  classify,
  classificationFacts,
  brilliantRules,
  type ClassificationInput,
  type RuleResult,
} from "./classify";
import { THRESHOLDS as T, type Classification } from "./config";
import { sacrificeSee, type SacrificeSee } from "./see";
import { isBookMove, openingAt } from "./openings";
import { explainMove } from "./coach";
import type { CoachExplanation } from "./coach";
export type ReviewedMove = {
  ply: number;
  san: string;
  uci: string;
  color: "w" | "b";
  fenBefore: string;
  fenAfter: string;
  classification: Classification;
  loss: number;
  accuracy: number;
  winBefore: number;
  winAfter: number;
  best: string;
  bestSan: string;
  pv: string[];
  before: Score;
  after: Score;
  explanation: string;
  /** The engine's best reply after this move (UCI), used to show the threat. */
  reply?: string[];
  coach?: CoachExplanation;
  diagnostics?: {
    see: SacrificeSee;
    alternativeWin?: number;
    alternativeSan?: string;
    alternativeMate?: boolean;
    alternativesVerified: boolean;
    rules: RuleResult[];
  };
};
export type Review = {
  version?: number;
  moves: ReviewedMove[];
  positions: Score[];
  accuracy: { w: number; b: number };
  depth: number;
  opening: ReturnType<typeof openingAt>;
  /** True while a review is still streaming in move by move. */
  partial?: boolean;
  /** Average depth Stockfish actually reached (timed reviews can stop short of `depth`). */
  reached?: number;
};
export const REVIEW_VERSION = 6;
const ALTERNATIVE_NODES = 1_500_000;
const POSITION_NODES = 2_500_000;
/** Stockfish 19 searches every position to this depth when time allows. */
export const REVIEW_DEPTH = 21;
/** A whole game review should be done within this many milliseconds. */
export const REVIEW_BUDGET_MS = 10_000;
/** Most of the budget goes to the positions; the rest to labels and checks. */
const POSITION_SHARE = 0.6;
const ALTERNATIVE_MS = 150;

/** Time per position so `count` searches on `workers` engines fit the budget. */
export function positionTime(count: number, workers: number, budget = REVIEW_BUDGET_MS) {
  if (count <= 0) return 0;
  const rounds = Math.ceil(count / Math.max(1, workers));
  return Math.max(40, Math.min(3000, Math.floor((budget * POSITION_SHARE) / rounds)));
}
export type ReviewEngine = Pick<Engine, "analyze">;
export type Progress = {
  done: number;
  total: number;
  cached: number;
  stage?: "labels";
};
const memory = new Map<string, Analysis>();
const CACHE = "aftermove.engine-cache.v1";
try {
  const entries = JSON.parse(localStorage.getItem(CACHE) || "[]") as [
    string,
    Analysis,
  ][];
  entries.forEach(([k, v]) => memory.set(k, v));
} catch {
  /* Cache unavailable or unit test environment. */
}
function persist() {
  try {
    localStorage.setItem(
      CACHE,
      JSON.stringify([...memory.entries()].slice(-400)),
    );
  } catch {
    /* The review still works without persistent caching. */
  }
}
function terminal(game: Chess): Score | undefined {
  if (game.isCheckmate())
    return { cp: game.turn() === "w" ? -100000 : 100000, mate: 0 };
  if (game.isDraw()) return { cp: 0 };
}
export async function reviewGame(
  data: GameData,
  depth: number,
  engine: ReviewEngine,
  onProgress: (p: Progress) => void,
  signal: AbortSignal,
  onPartial?: (review: Review) => void,
  /** Finish the whole game in about this long (0 = no time limit). */
  budgetMs = 0,
): Promise<Review> {
  const game = new Chess(data.initialFen);
  const builder = createReviewBuilder(data, depth, engine, signal, budgetMs > 0);
  const positions: Analysis[] = [],
    fens = [game.fen()],
    terminals: (Score | undefined)[] = [terminal(game)];
  data.moves.forEach((san) => {
    game.move(san);
    fens.push(game.fen());
    terminals.push(terminal(game));
  });
  let cached = 0;
  const keyFor = (fen: string) =>
    `sf19${currentFlavor()}:${depth}${budgetMs ? "t" : ""}:2:${fen}`;
  // Queue every uncached position up front. An engine pool searches several at
  // once; a single engine simply works through them in order. Moves are still
  // labelled strictly in order below, as their positions come back.
  if (signal.aborted) throw new DOMException("Review cancelled", "AbortError");
  // With a pool, each worker takes one contiguous stretch of the game.
  const lanes = (engine as { size?: number }).size ?? 1;
  const uncached = fens.filter((fen, i) => !terminals[i] && !memory.has(keyFor(fen))).length;
  // Each search stops at the depth or its share of the time budget, whichever
  // comes first, so a whole game takes about REVIEW_BUDGET_MS.
  const movetime = budgetMs ? positionTime(uncached, lanes, budgetMs) : undefined;
  let lastPartial = 0;
  const searches = fens.map((fen, i) => {
    if (terminals[i] || memory.has(keyFor(fen))) return undefined;
    const search = engine.analyze(fen, {
      depth,
      ...(movetime ? { movetime } : {}),
      // Fixed-depth searches can explode in forced-mate positions (one took
      // 29 s); the node cap bounds every position to a couple of seconds.
      nodes: POSITION_NODES,
      multiPv: 2,
      ...(lanes > 1 ? { lane: Math.floor((i * lanes) / fens.length) } : {}),
    });
    search.catch(() => {}); // Reported when awaited; avoids unhandled rejections.
    return search;
  });
  for (let i = 0; i < fens.length; i++) {
    if (signal.aborted)
      throw new DOMException("Review cancelled", "AbortError");
    const key = keyFor(fens[i]);
    let result = memory.get(key);
    if (terminals[i])
      result = {
        fen: fens[i],
        bestmove: "(none)",
        depth,
        lines: [{ depth, multiPv: 1, score: terminals[i]!, pv: [] }],
      };
    else if (result && !searches[i]) cached++;
    else {
      result = await searches[i]!;
      if (signal.aborted)
        throw new DOMException("Review cancelled", "AbortError");
      // A node-capped search may stop a little short of the depth; a mate
      // found early, or a search well into the requested depth, is still sound.
      const mate = result.lines[0]?.score.mate !== undefined;
      // A timed search reaches whatever depth the budget allows.
      if (!result.lines.length || (!movetime && !mate && result.depth < depth - 4))
        throw new Error(
          "The engine could not complete the requested review depth. Try again at a lower depth.",
        );
      memory.set(key, result);
    }
    positions.push(result);
    // Label each move as soon as both of its positions are known, so the
    // review can be read while the rest of the game is still being analyzed.
    if (i > 0) {
      await builder.add(i - 1, positions);
      // Redrawing the whole review after every move costs more than the
      // engine work; a few updates a second read just as live.
      const now = performance.now();
      if (onPartial && (!budgetMs || now - lastPartial > 400)) {
        lastPartial = now;
        onPartial({ ...builder.snapshot(positions), partial: true });
      }
    }
    onProgress({ done: i + 1, total: fens.length, cached });
    if (i % 8 === 0) persist();
    await new Promise((r) => setTimeout(r, 0));
  }
  persist();
  onProgress({
    done: fens.length,
    total: fens.length,
    cached,
    stage: "labels",
  });
  const searched = positions.filter((p, i) => !terminals[i] && p.depth > 0);
  const reached = searched.length
    ? Math.round(searched.reduce((n, p) => n + p.depth, 0) / searched.length)
    : depth;
  return { ...builder.snapshot(positions), reached };
}

/** Shared by browser reviews and the calibration label audit. */
export async function buildReview(
  data: GameData,
  positions: Analysis[],
  depth: number,
  engine: ReviewEngine,
  signal: AbortSignal,
): Promise<Review> {
  const builder = createReviewBuilder(data, depth, engine, signal);
  for (let i = 0; i < data.moves.length; i++) await builder.add(i, positions);
  return builder.snapshot(positions);
}

/** Classifies moves one at a time, in order, as their positions arrive. */
function createReviewBuilder(
  data: GameData,
  depth: number,
  engine: ReviewEngine,
  signal: AbortSignal,
  timed = false,
) {
  const moves: ReviewedMove[] = [];
  const replay = new Chess(data.initialFen);
  async function add(i: number, positions: Analysis[]) {
    if (signal.aborted)
      throw new DOMException("Review cancelled", "AbortError");
    const fens = positions.map((p) => p.fen);
    const san = data.moves[i];
    const side = replay.turn(),
      legalCount = replay.moves().length,
      before = positions[i].lines[0].score,
      after = positions[i + 1].lines[0].score,
      played = replay.move(san),
      winBefore = winningChance(before, side),
      winAfter = winningChance(after, side),
      loss = Math.max(0, winBefore - winAfter),
      best = positions[i].bestmove;
    let bestSan = "—";
    try {
      bestSan = new Chess(fens[i]).move(best).san;
    } catch {
      /* terminal */
    }
    const second = positions[i].lines[1];
    const see = sacrificeSee(fens[i], uci(played));
    const input: ClassificationInput = {
      ...classificationFacts(
        fens[i],
        uci(played),
        replay.history({ verbose: true }).at(-2),
      ),
      loss,
      winBefore,
      winAfter,
      book: isBookMove(data.initialFen, data.moves.slice(0, i + 1)),
      forced: legalCount === 1,
      best: uci(played) === best,
      mateInOne: Math.abs(before.mate ?? 0) === 1,
      secondGap: second ? winBefore - winningChance(second.score, side) : 0,
      see,
      forcesMate:
        after.mate !== undefined && after.cp * (side === "w" ? 1 : -1) > 0,
      previous: moves[i - 1]?.classification,
    };
    let alternativeSan: string | undefined;
    // Only a real, sound offer needs the expensive alternative search. Every
    // legal non-sacrificing move is included, not just the first two PVs.
    const preliminary = brilliantRules(input).filter(
      (r) => !r.needsAlternative,
    );
    if (preliminary.every((r) => r.passed)) {
      const alternatives = new Chess(fens[i])
        .moves({ verbose: true })
        .filter(
          (m) =>
            m.lan !== uci(played) &&
            sacrificeSee(fens[i], m.lan).loss <= T.nonSacrificeMaxLoss,
        )
        .map((m) => m.lan)
        .sort();
      input.alternativesVerified = true;
      if (alternatives.length) {
        const key = `sf19${currentFlavor()}:nonsac:${depth}:${fens[i]}:${alternatives.join(",")}`;
        let alternative = memory.get(key);
        if (!alternative) {
          // A searchmoves search over many alternatives can run for 20+ s at
          // full depth. The node cap keeps it to a second or two; it only has
          // to show whether a quiet move was about as good as the sacrifice.
          alternative = await engine.analyze(fens[i], {
            depth,
            nodes: ALTERNATIVE_NODES,
            ...(timed ? { movetime: ALTERNATIVE_MS } : {}),
            multiPv: 1,
            searchMoves: alternatives,
          });
          if (signal.aborted)
            throw new DOMException("Review cancelled", "AbortError");
          if (!alternative.lines.length)
            throw new Error(
              "The non-sacrificing alternative search did not finish. Retry the review.",
            );
          memory.set(key, alternative);
        }
        input.alternativeWin = winningChance(alternative.lines[0].score, side);
        input.alternativeMate =
          alternative.lines[0].score.mate !== undefined &&
          alternative.lines[0].score.cp * (side === "w" ? 1 : -1) > 0;
        alternativeSan = new Chess(fens[i]).move(alternative.bestmove).san;
      } else {
        input.alternativeWin = 0;
        input.alternativeMate = false;
      }
    }
    const classification = classify(input);
    const reviewed: ReviewedMove = {
      ply: i + 1,
      san,
      uci: uci(played),
      color: side,
      fenBefore: fens[i],
      fenAfter: fens[i + 1],
      classification,
      loss,
      accuracy: moveAccuracy(winBefore, winAfter),
      winBefore,
      winAfter,
      best,
      bestSan,
      pv: positions[i].lines[0].pv,
      before,
      after,
      explanation: "",
      reply: positions[i + 1].lines[0].pv.slice(0, 6),
      diagnostics: {
        see,
        alternativeSan,
        alternativeWin: input.alternativeWin,
        alternativeMate: input.alternativeMate,
        alternativesVerified: !!input.alternativesVerified,
        rules: brilliantRules(input),
      },
    };
    reviewed.coach = explainMove(reviewed, positions[i + 1].lines[0].pv);
    reviewed.explanation = [reviewed.coach.text, reviewed.coach.idea]
      .filter(Boolean)
      .join(" ");
    moves.push(reviewed);
    await new Promise((r) => setTimeout(r, 0));
  }
  function snapshot(positions: Analysis[]): Review {
    const done = [...moves];
    return {
      version: REVIEW_VERSION,
      moves: done,
      positions: positions
        .slice(0, done.length + 1)
        .map((p) => p.lines[0].score),
      accuracy: {
        w: gameAccuracy(done.filter((m) => m.color === "w")),
        b: gameAccuracy(done.filter((m) => m.color === "b")),
      },
      depth,
      opening: openingAt(data.initialFen, data.moves),
    };
  }
  return { add, snapshot };
}
