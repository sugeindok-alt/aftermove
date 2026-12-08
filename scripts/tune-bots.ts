/* Fast bot strength check: replays real positions from a finished calibration
   run, lets each bot level choose a move, and scores the choice against a
   reference search. Much quicker than full games, so configs can be tuned.

   npm run tune-bots -- --levels 600,1000,1300 --config my-levels.json */
import fs from "node:fs/promises";
import path from "node:path";
import { Chess } from "chess.js";
import { NodeEngine } from "./node-engine";
import { pickHumanMove } from "../src/game/human-bot";
import { BOT_LEVELS, type BotParameters } from "../src/game/bot-config";
import { winningChance, moveAccuracy, gameAccuracy } from "../src/review/math";
import { estimatedRating } from "../src/review/summary";
import type { Analysis } from "../src/engine/Engine";

const args = process.argv.slice(2),
  arg = (name: string, fallback: string) => {
    const i = args.indexOf("--" + name);
    return i < 0 ? fallback : args[i + 1];
  };
const levels = arg("levels", "600,1000,1300,1600,1900,2300").split(",").map(Number),
  source = arg("source", "calibration/validation-1"),
  every = Number(arg("every", "3")),
  maxGames = Number(arg("games", "40")),
  repeats = Number(arg("repeats", "2")),
  reviewNodes = 250000;
const configFile = arg("config", "");
if (configFile) {
  const rows = JSON.parse(await fs.readFile(configFile, "utf8")) as BotParameters[];
  BOT_LEVELS.splice(0, BOT_LEVELS.length, ...rows);
}

type Game = { initialFen: string; moves: string[]; positions: Analysis[] };
const games = (JSON.parse(
  await fs.readFile(path.join(source, "games.json"), "utf8"),
) as Game[]).slice(0, maxGames);
const cacheFile = "calibration/tune-cache.json";
const cache = new Map<string, Analysis>();
for (const file of [path.join(source, "review-cache.json"), cacheFile])
  try {
    for (const [k, v] of JSON.parse(await fs.readFile(file, "utf8"))) cache.set(k, v);
  } catch {
    /* Not there yet. */
  }
const engine = new NodeEngine(process.cwd(), 1),
  reference = new NodeEngine(process.cwd(), 3);

async function review(fen: string): Promise<Analysis> {
  const board = new Chess(fen);
  if (board.isCheckmate())
    return { fen, bestmove: "(none)", depth: 0, lines: [{ depth: 0, multiPv: 1, pv: [], score: { cp: board.turn() === "w" ? -100000 : 100000, mate: 0 } }] };
  if (board.isDraw())
    return { fen, bestmove: "(none)", depth: 0, lines: [{ depth: 0, multiPv: 1, pv: [], score: { cp: 0 } }] };
  const key = `sf19lite:${reviewNodes}:${fen}`;
  let found = cache.get(key);
  if (!found) {
    found = await reference.analyze(fen, { nodes: reviewNodes, multiPv: 1, clearHash: true });
    cache.set(key, found);
  }
  return found;
}

// Positions: every few plies of each game, from move 3 on, as sequences per game side.
const samples: { game: number; side: "w" | "b"; fen: string; ply: number }[] = [];
games.forEach((g, gi) => {
  const board = new Chess(g.initialFen);
  g.moves.forEach((m, i) => {
    if (i >= 4 && i < 120 && i % every === 0 && !board.isGameOver())
      samples.push({ game: gi, side: board.turn(), fen: board.fen(), ply: i + 2 });
    board.move(m);
  });
});
console.log(`${samples.length} positions × ${repeats} from ${games.length} games`);

let seed = 1234;
const random = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
const rows = [];
for (const rating of levels) {
  const perGame = new Map<string, { accuracy: number; winBefore: number; winAfter: number }[]>();
  let loss = 0,
    n = 0,
    blunders = 0,
    mistakes = 0;
  const t0 = performance.now();
  for (let r = 0; r < repeats; r++)
    for (const s of samples) {
      const decision = await pickHumanMove(engine, s.fen, rating, "solid", { ply: s.ply, random });
      const board = new Chess(s.fen);
      board.move(decision.move);
      const before = (await review(s.fen)).lines[0].score,
        after = (await review(board.fen())).lines[0].score;
      const wb = winningChance(before, s.side),
        wa = winningChance(after, s.side),
        sign = s.side === "w" ? 1 : -1;
      loss += Math.min(1000, Math.max(0, (before.cp - after.cp) * sign));
      n++;
      if (wb - wa > 20) blunders++;
      else if (wb - wa > 10) mistakes++;
      const key = `${r}:${s.game}:${s.side}`;
      if (!perGame.has(key)) perGame.set(key, []);
      perGame.get(key)!.push({ accuracy: moveAccuracy(wb, wa), winBefore: wb, winAfter: wa });
    }
  const accs = [...perGame.values()].map((m) => gameAccuracy(m));
  const accuracy = accs.reduce((a, b) => a + b, 0) / accs.length;
  rows.push({
    rating,
    accuracy: +accuracy.toFixed(1),
    looksLike: estimatedRating(accuracy),
    acpl: Math.round(loss / n),
    blunderPct: +((100 * blunders) / n).toFixed(1),
    mistakePct: +((100 * mistakes) / n).toFixed(1),
    seconds: Math.round((performance.now() - t0) / 1000),
  });
  console.table(rows);
  await fs.writeFile(cacheFile, JSON.stringify([...cache]));
}
engine.dispose();
reference.dispose();
