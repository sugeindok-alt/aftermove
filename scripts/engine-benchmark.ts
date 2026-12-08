import { NodeEngine } from "./node-engine";
import { START } from "../src/game/chess";
const engine = new NodeEngine(process.cwd(), Number(process.argv[2] || 1));
for (const nodes of [1000, 32000, 1000000]) {
  const start = performance.now();
  const result = await engine.analyze(START, {
    nodes,
    multiPv: 10,
    clearHash: true,
  });
  console.log(
    JSON.stringify({
      nodes,
      ms: Math.round(performance.now() - start),
      depth: result.depth,
      lines: result.lines.length,
      best: result.bestmove,
    }),
  );
}
engine.dispose();
