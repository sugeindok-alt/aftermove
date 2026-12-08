/* Checks every endgame drill with Stockfish: "mate"/"promote" drills must be
   clearly winning for you, "hold" drills must be a real draw.
   npm run verify-drills */
import { Chess } from "chess.js";
import { NodeEngine } from "./node-engine";
import { DRILLS } from "../src/train/endgames";

const engine = new NodeEngine(process.cwd(), 3);
const KNOWN_WINS = new Set(["bn-k"]);
let bad = 0;
for (const d of DRILLS) {
  let note = "";
  try {
    const g = new Chess(d.fen);
    if (g.isGameOver()) throw new Error("already over");
    // The depth cap matters: with a mate found early, a node-only search can
    // run on at maximum depth and never return.
    const a = await engine.analyze(d.fen, { nodes: 4_000_000, depth: 40, multiPv: 1, clearHash: true });
    const s = a.lines[0].score,
      sign = g.turn() === "w" ? 1 : -1;
    // Score from the drill player's point of view (they are the side to move).
    const mine = s.mate !== undefined ? (s.cp * sign > 0 ? 99999 : -99999) : s.cp * sign;
    // Bishop + knight vs king is a forced win, but the mate is too long for a
    // short search without tablebases; any clear plus is enough there.
    const ok = d.goal === "hold" ? Math.abs(mine) <= 150 : mine >= (KNOWN_WINS.has(d.id) ? 100 : 400);
    note = `${s.mate !== undefined ? "mate " + s.mate : (mine / 100).toFixed(2)} depth ${a.depth}`;
    if (!ok) bad++;
    console.log(`${ok ? "ok " : "BAD"} ${d.id.padEnd(20)} ${d.goal.padEnd(7)} ${note}`);
  } catch (e) {
    bad++;
    console.log(`BAD ${d.id.padEnd(20)} ${(e as Error).message}`);
  }
}
engine.dispose();
console.log(bad ? `${bad} drill(s) need fixing` : "All drills verified");
process.exitCode = bad ? 1 : 0;
