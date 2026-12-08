import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { availableParallelism } from "node:os";
import { Chess } from "chess.js";
import { NodeEngine } from "./node-engine";
import { pickHumanMove } from "../src/game/human-bot";
import { BOT_LEVELS, botParameters } from "../src/game/bot-config";
import { gameResult, START } from "../src/game/chess";
import { winningChance, moveAccuracy, gameAccuracy } from "../src/review/math";
import type { Analysis } from "../src/engine/Engine";
import type { Score } from "../src/engine/protocol";
const args = process.argv.slice(2),
  arg = (name: string, fallback: string) => {
    const index = args.indexOf("--" + name);
    return index < 0 ? fallback : args[index + 1];
  };
const levels = arg("levels", "400,800,1200,1600,2000,2400")
    .split(",")
    .map(Number),
  gamesPerLevel = Number(arg("games", "20")),
  maxPlies = Number(arg("max-plies", "240")),
  reviewNodes = Number(arg("review-nodes", "250000")),
  threads = Number(
    arg(
      "threads",
      String(Math.max(1, Math.min(4, availableParallelism() - 1))),
    ),
  ),
  seed = Number(arg("seed", "42819"));
if (
  !levels.length ||
  levels.some(
    (rating) => !Number.isInteger(rating) || rating < 400 || rating > 2400,
  ) ||
  !Number.isInteger(gamesPerLevel) ||
  gamesPerLevel < 2 ||
  !Number.isInteger(maxPlies) ||
  maxPlies < 20 ||
  !Number.isInteger(reviewNodes) ||
  reviewNodes < 1000 ||
  !Number.isInteger(threads) ||
  threads < 1 ||
  threads > 4 ||
  !Number.isInteger(seed)
) {
  throw new Error(
    "Invalid calibration settings: ratings 400–2400, at least 2 games, 20 plies and 1,000 review nodes, and 1–4 threads are required.",
  );
}
const configHash = createHash("sha256")
  .update(JSON.stringify(BOT_LEVELS))
  .digest("hex")
  .slice(0, 12);
const pickerHash = createHash("sha256")
  .update(await fs.readFile("src/game/human-bot.ts"))
  .digest("hex")
  .slice(0, 12);
const output = path.resolve(
  arg("out", `calibration/${configHash}-${gamesPerLevel}games`),
);
await fs.mkdir(output, { recursive: true });
const metadata = {
  engine: "Stockfish 19 Lite WASM (same npm build/network as app)",
  configHash,
  pickerHash,
  config: BOT_LEVELS,
  levels,
  gamesPerLevel,
  maxPlies,
  reviewNodes,
  threads,
  seed,
  started: new Date().toISOString(),
};
try {
  const previous = JSON.parse(
    await fs.readFile(path.join(output, "config.json"), "utf8"),
  );
  if (
    [
      "configHash",
      "pickerHash",
      "reviewNodes",
      "threads",
      "seed",
      "maxPlies",
    ].some((key) => previous[key] !== metadata[key as keyof typeof metadata])
  )
    throw new Error(
      "Calibration directory belongs to different settings. Use a new --out directory.",
    );
  metadata.started = previous.started;
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}
await fs.writeFile(
  path.join(output, "config.json"),
  JSON.stringify(metadata, null, 2),
);
const botEngine = new NodeEngine(process.cwd(), threads),
  reviewEngine = new NodeEngine(process.cwd(), threads);
const controller = new AbortController();
process.once("SIGINT", () => {
  controller.abort();
  botEngine.stop();
  reviewEngine.stop();
});
const checkCancelled = () => {
  if (controller.signal.aborted)
    throw new DOMException("Calibration interrupted", "AbortError");
};
const cache = new Map<string, Analysis>();
const cacheFile = path.join(output, "review-cache.json");
try {
  for (const [key, value] of JSON.parse(await fs.readFile(cacheFile, "utf8")))
    cache.set(key, value);
} catch {
  /* First calibration. */
}
const positionsFile = path.join(output, "games.json");
type Result = {
  id: string;
  white: number;
  black: number;
  result: string;
  reason: string;
  initialFen: string;
  moves: string[];
  opening: string[];
  positions: Analysis[];
  decisions: {
    side: "w" | "b";
    mode: string;
    nodes: number;
    shallowLoss?: number;
    verifiedLoss?: number;
    modelLoss?: number;
    modelDepth?: number;
  }[];
};
let results: Result[] = [];
try {
  results = JSON.parse(await fs.readFile(positionsFile, "utf8"));
} catch {
  /* New run. */
}
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const openings = [
  ["e4", "e5"],
  ["d4", "d5"],
  ["e4", "c5"],
  ["Nf3", "d5"],
  ["c4", "e5"],
  ["d4", "Nf6"],
  ["e4", "e6"],
  ["e4", "c6"],
  ["d4", "f5"],
  ["c4", "Nf6"],
];
const schedule = levels.flatMap((rating) =>
  Array.from({ length: gamesPerLevel }, (_, i) => ({
    id: `${rating}-${i}`,
    white: i % 2 === 0 ? rating : rating + (i % 4 < 2 ? -200 : 200),
    black: i % 2 === 0 ? rating + (i % 4 < 2 ? -200 : 200) : rating,
    opening: openings[Math.floor(i / 2) % openings.length],
  })),
);
function terminal(board: Chess): Score | undefined {
  if (board.isCheckmate())
    return { cp: board.turn() === "w" ? -100000 : 100000, mate: 0 };
  if (board.isDraw()) return { cp: 0 };
}
async function reviewPosition(board: Chess): Promise<Analysis> {
  checkCancelled();
  const fen = board.fen(),
    score = terminal(board);
  if (score)
    return {
      fen,
      bestmove: "(none)",
      depth: 0,
      lines: [{ depth: 0, multiPv: 1, score, pv: [] }],
    };
  const key = `sf19lite:${reviewNodes}:${fen}`;
  let found = cache.get(key);
  if (!found) {
    found = await reviewEngine.analyze(fen, {
      nodes: reviewNodes,
      multiPv: 2,
      clearHash: true,
    });
    checkCancelled();
    if (!found.lines.length)
      throw new Error("Reference engine returned no score");
    cache.set(key, found);
  }
  return found;
}
function report() {
  const rows = levels.map((rating) => {
    let losses: number[] = [],
      accuracies: number[] = [],
      blunders = 0,
      playedGames = 0,
      belowScore = 0,
      belowGames = 0,
      aboveScore = 0,
      aboveGames = 0,
      unfinished = 0;
    for (const game of results) {
      if (game.white !== rating && game.black !== rating) continue;
      playedGames++;
      const side = game.white === rating ? "w" : "b",
        opponent = side === "w" ? game.black : game.white;
      if (game.result === "*") unfinished++;
      else {
        const score =
          game.result === "1/2-1/2"
            ? 0.5
            : (game.result === "1-0") === (side === "w")
              ? 1
              : 0;
        if (opponent < rating) {
          belowScore += score;
          belowGames++;
        } else {
          aboveScore += score;
          aboveGames++;
        }
      }
      const chess = new Chess(game.initialFen);
      const gameMetrics: {
        accuracy: number;
        winBefore: number;
        winAfter: number;
      }[] = [];
      for (let i = 0; i < game.moves.length; i++) {
        const turn = chess.turn();
        chess.move(game.moves[i]);
        if (turn !== side) continue;
        const before = game.positions[i].lines[0].score,
          after = game.positions[i + 1].lines[0].score,
          sign = side === "w" ? 1 : -1;
        losses.push(Math.min(1000, Math.max(0, (before.cp - after.cp) * sign)));
        const winBefore = winningChance(before, side),
          winAfter = winningChance(after, side);
        if (winBefore - winAfter > 20) blunders++;
        gameMetrics.push({
          accuracy: moveAccuracy(winBefore, winAfter),
          winBefore,
          winAfter,
        });
      }
      if (gameMetrics.length) accuracies.push(gameAccuracy(gameMetrics));
    }
    const cpl = losses.length
        ? losses.reduce((a, b) => a + b, 0) / losses.length
        : null,
      target = botParameters(rating).targetCpl,
      scoreBelow = belowGames ? belowScore / belowGames : null;
    return {
      rating,
      games: playedGames,
      moves: losses.length,
      avgCentipawnLoss: cpl,
      targetCpl: target,
      cplWithin15Percent:
        cpl !== null && Math.abs(cpl - target) / target <= 0.15,
      blundersPerGame: playedGames ? blunders / playedGames : null,
      accuracy: accuracies.length
        ? accuracies.reduce((a, b) => a + b, 0) / accuracies.length
        : null,
      scoreBelow,
      belowGames,
      scoreAbove: aboveGames ? aboveScore / aboveGames : null,
      aboveGames,
      unfinished,
      neighborScoreAbout075:
        scoreBelow !== null && scoreBelow >= 0.65 && scoreBelow <= 0.85,
    };
  });
  return {
    ...metadata,
    updated: new Date().toISOString(),
    finished:
      results.length === schedule.length ? new Date().toISOString() : undefined,
    completedGames: results.length,
    totalScheduled: schedule.length,
    passed:
      results.length === schedule.length &&
      rows.every(
        (row) =>
          row.cplWithin15Percent &&
          row.neighborScoreAbout075 &&
          row.belowGames >= Math.min(8, gamesPerLevel / 2),
      ),
    rows,
  };
}
async function persist() {
  const write = async (file: string, value: string) => {
    const temp = file + `.tmp-${process.pid}`;
    await fs.writeFile(temp, value);
    await fs.rename(temp, file);
  };
  await write(positionsFile, JSON.stringify(results));
  await write(cacheFile, JSON.stringify([...cache]));
  await write(
    path.join(output, "report.json"),
    JSON.stringify(report(), null, 2),
  );
}
console.log(
  JSON.stringify({
    run: output,
    scheduled: schedule.length,
    resume: results.length,
    reviewNodes,
    threads,
    configHash,
  }),
);
const start = performance.now();
try {
  for (const spec of schedule) {
    checkCancelled();
    if (results.some((g) => g.id === spec.id)) continue;
    const random = rng(
        seed +
          spec.white * 73 +
          spec.black * 211 +
          Number(spec.id.split("-")[1]) * 997,
      ),
      board = new Chess(START);
    for (const move of spec.opening) board.move(move);
    const initialFen = board.fen(),
      moves: string[] = [],
      decisions: Result["decisions"] = [];
    let result = gameResult(board);
    while (!result && moves.length < maxPlies) {
      const side = board.turn(),
        rating = side === "w" ? spec.white : spec.black,
        decision = await pickHumanMove(
          botEngine,
          board.fen(),
          rating,
          "solid",
          {
            ply: moves.length + spec.opening.length,
            previous: board.history({ verbose: true }).at(-1),
            random,
            signal: controller.signal,
          },
        );
      board.move(decision.move);
      moves.push(board.history().at(-1)!);
      decisions.push({
        side,
        mode: decision.mode,
        nodes: decision.nodes,
        shallowLoss: decision.shallowLoss,
        verifiedLoss: decision.verifiedLoss,
        modelLoss: decision.modelLoss,
        modelDepth: decision.modelDepth,
      });
      result = gameResult(board);
      if (moves.length % 40 === 0)
        console.log(
          `Playing ${spec.id}: ${spec.white}–${spec.black}, ${moves.length} plies`,
        );
    }
    const replay = new Chess(initialFen),
      positions: Analysis[] = [await reviewPosition(replay)];
    for (const move of moves) {
      replay.move(move);
      positions.push(await reviewPosition(replay));
    }
    const record: Result = {
      ...spec,
      initialFen,
      moves,
      decisions,
      positions,
      result: result?.result || "*",
      reason:
        result?.reason ||
        "Unfinished at safety ply limit (excluded from score)",
    };
    results.push(record);
    await persist();
    const pgn = new Chess(initialFen);
    for (const [key, value] of Object.entries({
      White: `Aftermove ${spec.white}`,
      Black: `Aftermove ${spec.black}`,
      Result: record.result,
      Event: "Aftermove fixed-node calibration",
    }))
      pgn.setHeader(key, value);
    for (const move of moves) pgn.move(move);
    await fs.writeFile(path.join(output, `${spec.id}.pgn`), pgn.pgn());
    console.log(
      JSON.stringify({
        game: results.length,
        total: schedule.length,
        id: spec.id,
        white: spec.white,
        black: spec.black,
        result: record.result,
        reason: record.reason,
        plies: moves.length,
        elapsedSeconds: Math.round((performance.now() - start) / 1000),
        running: report()
          .rows.filter((r) => r.games)
          .map((r) => ({
            rating: r.rating,
            cpl: r.avgCentipawnLoss && Math.round(r.avgCentipawnLoss),
            scoreBelow: r.scoreBelow,
          })),
      }),
    );
  }
  const summary = report();
  console.table(
    summary.rows.map((r) => ({
      rating: r.rating,
      ACPL: r.avgCentipawnLoss?.toFixed(1),
      target: r.targetCpl,
      blunders: r.blundersPerGame?.toFixed(2),
      accuracy: r.accuracy?.toFixed(1),
      below: r.scoreBelow?.toFixed(2),
      above: r.scoreAbove?.toFixed(2),
      unfinished: r.unfinished,
      passCpl: r.cplWithin15Percent,
      passScore: r.neighborScoreAbout075,
    })),
  );
  console.log(
    JSON.stringify({
      passed: summary.passed,
      report: path.join(output, "report.json"),
    }),
  );
} catch (error) {
  if ((error as Error).name !== "AbortError") throw error;
  console.log(
    "Calibration interrupted. Completed games have been saved; rerun the same command to resume.",
  );
  process.exitCode = 130;
} finally {
  await persist();
  botEngine.dispose();
  reviewEngine.dispose();
}
