import { Chess, type Move } from "chess.js";
import type { Analysis, AnalyzeOptions } from "../engine/Engine";
import type { EngineLine } from "../engine/protocol";
import {
  winningChance,
  winPercentDifference,
  winSlopeScale,
} from "../review/math";
import { VALUES } from "./chess";
import { botParameters, type BotParameters } from "./bot-config";
import type { Style } from "./bots";
export type SearchEngine = {
  analyze: (fen: string, options?: AnalyzeOptions) => Promise<Analysis>;
};
export type BotDecision = {
  move: string;
  delayMs: number;
  mode: "softmax" | "mistake" | "missed-chance" | "forced";
  nodes: number;
  candidateCount: number;
  shallowLoss?: number;
  verifiedLoss?: number;
  modelLoss?: number;
  modelDepth?: number;
};
export function sampleWeights(weights: number[], random = Math.random): number {
  const sum = weights.reduce((a, b) => a + b, 0);
  let n = random() * sum;
  for (let i = 0; i < weights.length; i++) {
    n -= weights[i];
    if (n < 0) return i;
  }
  return Math.max(0, weights.length - 1);
}
export function plausibleMove(
  board: Chess,
  move: Move,
  rating: number,
): boolean {
  if (
    rating <= 400 ||
    board.isCheck() ||
    move.piece !== "k" ||
    move.isKingsideCastle() ||
    move.isQueensideCastle()
  )
    return true;
  // Pawns do not keep a rook ending in the opening. King activity is normal
  // once the heavy/minor-piece force has thinned out, even with many pawns.
  const force = board
    .board()
    .flat()
    .reduce(
      (sum, piece) =>
        sum +
        (piece && piece.type !== "p" && piece.type !== "k"
          ? VALUES[piece.type]
          : 0),
      0,
    );
  return force <= 20 || !!move.captured;
}
export function styleBias(
  board: Chess,
  move: Move,
  style: Style,
  ply: number,
): number {
  const next = new Chess(board.fen());
  next.move(move);
  const safe = !next.isAttacked(move.to, next.turn());
  if (style === "solid")
    return (
      (safe ? 0.15 : -0.12) +
      (move.isKingsideCastle() || move.isQueensideCastle() ? 0.12 : 0)
    );
  if (style === "aggressive")
    return (next.isCheck() ? 0.18 : 0) + (move.captured ? 0.12 : 0);
  return (
    (ply < 20 && !safe && move.piece !== "k" ? 0.16 : 0) +
    (next.isCheck() ? 0.08 : 0)
  );
}
export function moveProbabilities(
  fen: string,
  lines: EngineLine[],
  parameters: BotParameters,
  style: Style,
  ply: number,
): { move: string; probability: number }[] {
  const board = new Chess(fen),
    legal = board.moves({ verbose: true }),
    side = board.turn();
  let choices = lines.flatMap((line) => {
    const move = legal.find((m) => m.lan === line.pv[0]);
    // The engine's objectively best king move can be a necessary defence.
    // The opening restriction applies to randomly sampled inferior king walks.
    return move &&
      (line.pv[0] === lines[0]?.pv[0] ||
        plausibleMove(board, move, parameters.rating))
      ? [{ line, move, win: winningChance(line.score, side) }]
      : [];
  });
  if (!choices.length)
    choices = lines.flatMap((line) => {
      const move = legal.find((m) => m.lan === line.pv[0]);
      return move ? [{ line, move, win: winningChance(line.score, side) }] : [];
    });
  // Preserve a proven mate unless the explicit mistake branch above missed it.
  // All mating lines have 100 win%, so break that tie by the shortest mate.
  const mating = choices.filter(
    (c) =>
      c.line.score.mate !== undefined &&
      c.line.score.cp * (side === "w" ? 1 : -1) > 0,
  );
  if (mating.length) {
    const distance = Math.min(
      ...mating.map((c) => Math.abs(c.line.score.mate!)),
    );
    choices = mating.filter((c) => Math.abs(c.line.score.mate!) === distance);
  }
  const sign = side === "w" ? 1 : -1;
  const bestCp = Math.max(...choices.map((c) => c.line.score.cp * sign));
  // Evaluate the logistic difference through its small tail. Subtracting two
  // values rounded to 100% otherwise makes a won position uniformly random.
  // In won/lost positions the logistic curve flattens. Scale temperature with
  // its slope so saturated win percentages do not turn into uniform nonsense.
  const temperature = Math.max(
    1e-14,
    parameters.temperature * winSlopeScale(bestCp),
  );
  const weights = choices.map((c) =>
    Math.exp(
      Math.max(
        -700,
        winPercentDifference(c.line.score.cp * sign, bestCp) / temperature +
          styleBias(board, c.move, style, ply),
      ),
    ),
  );
  const sum = weights.reduce((a, b) => a + b, 0);
  return choices.map((c, i) => ({
    move: c.move.lan,
    probability: weights[i] / sum,
  }));
}
export function cosmeticThinkTime(
  board: Chess,
  move: string,
  lines: EngineLine[],
  params: BotParameters,
  previous?: Move,
  random = Math.random,
): number {
  const selected = board.moves({ verbose: true }).find((m) => m.lan === move),
    recapture = !!(
      selected?.captured &&
      previous?.captured &&
      previous.to === selected.to
    );
  const side = board.turn(),
    wins = lines.map((l) => winningChance(l.score, side)).sort((a, b) => b - a),
    gap = (wins[0] ?? 0) - (wins[1] ?? 0);
  const complexity =
    Math.min(1, board.moves().length / 40) *
    (gap > 18 ? 0.2 : 1) *
    (recapture ? 0.08 : 1);
  return Math.round(
    Math.max(
      params.thinkMinMs,
      Math.min(
        params.thinkMaxMs,
        params.thinkBaseMs +
          complexity * params.thinkComplexityMs * (0.65 + random() * 0.5),
      ),
    ),
  );
}
export async function pickHumanMove(
  engine: SearchEngine,
  fen: string,
  rating: number,
  style: Style,
  options: {
    ply?: number;
    previous?: Move;
    random?: () => number;
    signal?: AbortSignal;
  } = {},
): Promise<BotDecision> {
  const params = botParameters(rating),
    random = options.random || Math.random,
    board = new Chess(fen),
    legal = board.moves({ verbose: true }),
    ply = options.ply || 0;
  const check = () => {
    if (options.signal?.aborted)
      throw new DOMException("Bot move cancelled", "AbortError");
  };
  check();
  if (!legal.length) throw new Error("No legal bot move");
  if (legal.length === 1)
    return {
      move: legal[0].lan,
      delayMs: params.thinkMinMs,
      mode: "forced",
      nodes: 0,
      candidateCount: 1,
    };
  let searchedNodes = params.nodes;
  const deep = await engine.analyze(fen, {
    nodes: params.nodes,
    multiPv: params.multiPv,
    clearHash: true,
  });
  check();
  const bestMove = legal.find((m) => m.lan === deep.bestmove),
    side = board.turn(),
    sign = side === "w" ? 1 : -1;
  const wantsMistake = random() < params.blunderChance;
  const opportunity =
    !!bestMove?.captured || deep.lines[0]?.score.mate !== undefined;
  const wantsMiss = opportunity && random() < params.missChance;
  if (wantsMistake || wantsMiss) {
    const shallow = await engine.analyze(fen, {
      nodes: params.shallowNodes,
      depth: params.shallowDepth,
      multiPv: Math.min(legal.length, 32),
      clearHash: true,
    });
    check();
    searchedNodes += params.shallowNodes;
    const shallowBest = Math.max(
      ...shallow.lines.map((l) => l.score.cp * sign),
    );
    const tempting = shallow.lines
      .filter((l) => {
        const move = legal.find((m) => m.lan === l.pv[0]);
        return (
          move &&
          move.lan !== deep.bestmove &&
          plausibleMove(board, move, rating) &&
          shallowBest - l.score.cp * sign <= params.shallowWindow &&
          (!wantsMiss ||
            !move.captured ||
            (!!bestMove?.captured &&
              VALUES[move.captured] < VALUES[bestMove.captured]))
        );
      })
      .slice(0, 9);
    if (tempting.length) {
      const rootMoves = [
        ...new Set([deep.bestmove, ...tempting.map((l) => l.pv[0])]),
      ];
      const verified = await engine.analyze(fen, {
        nodes: params.probeNodes,
        multiPv: rootMoves.length,
        searchMoves: rootMoves,
        clearHash: true,
      });
      check();
      searchedNodes += params.probeNodes;
      const best = Math.max(...verified.lines.map((l) => l.score.cp * sign));
      const traps = verified.lines.flatMap((l) => {
        const shallowLine = tempting.find((t) => t.pv[0] === l.pv[0]),
          loss = Math.min(1000, best - l.score.cp * sign);
        return shallowLine && loss >= params.mistakeMinCp
          ? [
              {
                move: l.pv[0],
                loss,
                shallowLoss: shallowBest - shallowLine.score.cp * sign,
              },
            ]
          : [];
      });
      if (traps.length) {
        const trap =
          traps[
            sampleWeights(
              traps.map((t) =>
                Math.exp(-Math.abs(t.loss - params.mistakeTargetCp) / 160),
              ),
              random,
            )
          ];
        return {
          move: trap.move,
          delayMs: cosmeticThinkTime(
            board,
            trap.move,
            deep.lines,
            params,
            options.previous,
            random,
          ),
          mode: wantsMiss ? "missed-chance" : "mistake",
          nodes: searchedNodes,
          candidateCount: traps.length,
          shallowLoss: trap.shallowLoss,
          verifiedLoss: trap.loss,
        };
      }
    }
  }
  const probabilities = moveProbabilities(fen, deep.lines, params, style, ply);
  const move = probabilities.length
    ? probabilities[
        sampleWeights(
          probabilities.map((p) => p.probability),
          random,
        )
      ].move
    : deep.bestmove;
  if (!legal.some((m) => m.lan === move))
    throw new Error("Engine returned an illegal bot move");
  return {
    move,
    delayMs: cosmeticThinkTime(
      board,
      move,
      deep.lines,
      params,
      options.previous,
      random,
    ),
    mode: "softmax",
    nodes: searchedNodes,
    candidateCount: probabilities.length,
    modelLoss: Math.max(
      0,
      Math.max(...deep.lines.map((l) => l.score.cp * sign)) -
        (deep.lines.find((l) => l.pv[0] === move)?.score.cp ?? 0) * sign,
    ),
    modelDepth: deep.depth,
  };
}
