import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { NodeEngine } from "./node-engine";
import { reviewGame, buildReview, type Review } from "../src/review/review";
import { importGame, type GameData } from "../src/game/chess";
import type { Analysis, AnalyzeOptions } from "../src/engine/Engine";
const hash = createHash("sha256");
for (const file of ["review", "classify", "see", "config"])
  hash.update(await fs.readFile(`src/review/${file}.ts`));
const algorithm = hash.digest("hex").slice(0, 12),
  output = path.resolve("calibration/labels", algorithm);
await fs.mkdir(output, { recursive: true });
const engine = new NodeEngine(process.cwd(), 4),
  signal = new AbortController().signal;
const cacheFile = path.resolve("calibration/labels/engine-cache.json");
let cached: [string, Analysis][] = [];
try {
  cached = JSON.parse(await fs.readFile(cacheFile, "utf8"));
} catch {
  /* First audit. */
}
const engineCache = new Map(cached);
const cachedEngine = {
  async analyze(fen: string, options: AnalyzeOptions = {}) {
    const key = JSON.stringify(["sf19lite", fen, options]);
    let result = engineCache.get(key);
    if (!result) {
      result = await engine.analyze(fen, options);
      engineCache.set(key, result);
    }
    return result;
  },
};
const opera = importGame(
  "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0",
);
type Audit = {
  key: string;
  source: string;
  id: string;
  plies: number;
  count: number;
  brilliants: Review["moves"];
};
let audits: Audit[] = [];
try {
  audits = JSON.parse(
    await fs.readFile(path.join(output, "audit.json"), "utf8"),
  ).games;
} catch {
  /* New algorithm. */
}
try {
  let review: Review;
  try {
    review = JSON.parse(
      await fs.readFile(path.join(output, "opera.json"), "utf8"),
    );
  } catch {
    review = await reviewGame(
      opera,
      16,
      cachedEngine,
      (p) => {
        if (p.done % 8 === 0) console.log(`Opera: ${p.done}/${p.total}`);
      },
      signal,
    );
    await fs.writeFile(
      path.join(output, "opera.json"),
      JSON.stringify(review, null, 2),
    );
  }
  const knight = review.moves[18],
    queen = review.moves[30];
  console.log(
    JSON.stringify({
      opera: {
        knight: knight.classification,
        knightSee: knight.diagnostics?.see.loss,
        queen: queen.classification,
        queenSee: queen.diagnostics?.see.loss,
        queenAlternative: queen.diagnostics,
      },
    }),
  );
  if (
    knight.classification === "Brilliant" ||
    queen.classification !== "Brilliant"
  )
    throw new Error("Opera Game classification regression failed");
  if (!process.argv.includes("--opera-only")) {
    const dirs = await fs.readdir("calibration", { withFileTypes: true });
    for (const dir of dirs.filter(
      (d) => d.isDirectory() && d.name !== "labels",
    )) {
      let games: (GameData & { id: string; positions: Analysis[] })[];
      try {
        games = JSON.parse(
          await fs.readFile(
            path.join("calibration", dir.name, "games.json"),
            "utf8",
          ),
        );
      } catch {
        continue;
      }
      for (const game of games) {
        const key =
          dir.name +
          ":" +
          game.id +
          ":" +
          createHash("sha256")
            .update(game.initialFen + game.moves.join(" "))
            .digest("hex")
            .slice(0, 12);
        if (audits.some((a) => a.key === key)) continue;
        const review = await buildReview(
          { ...game, headers: {} },
          game.positions,
          16,
          cachedEngine,
          signal,
        );
        const brilliants = review.moves.filter(
          (m) => m.classification === "Brilliant",
        );
        audits.push({
          key,
          source: dir.name,
          id: game.id,
          plies: game.moves.length,
          count: brilliants.length,
          brilliants,
        });
        const total = audits.reduce((sum, g) => sum + g.count, 0);
        const report = {
          algorithm,
          gamesAudited: audits.length,
          brilliants: total,
          brilliantsPerGame: total / audits.length,
          passed: total / audits.length < 0.1,
          games: audits,
        };
        await fs.writeFile(
          path.join(output, "audit.json"),
          JSON.stringify(report, null, 2),
        );
        console.log(
          JSON.stringify({
            games: audits.length,
            brilliants: total,
            perGame: report.brilliantsPerGame,
            latest: `${dir.name}/${game.id}`,
          }),
        );
      }
    }
  }
  console.log(JSON.stringify({ output }));
} finally {
  engine.dispose();
  await fs.writeFile(cacheFile, JSON.stringify([...engineCache]));
}
