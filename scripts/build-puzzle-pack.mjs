// Rebuild a bounded, deterministic CC0 sample without downloading the full archive.
import { Readable } from "node:stream";
import { createInterface } from "node:readline";
import { createZstdDecompress, gzipSync } from "node:zlib";
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { Chess } from "chess.js";

const source = "https://database.lichess.org/lichess_db_puzzle.csv.zst";
const controller = new AbortController();
const response = await fetch(source, { signal: controller.signal });
if (!response.ok) throw new Error(`Dataset download: ${response.status}`);
// The export starts with a zstd skippable metadata frame. Node's decoder
// currently rejects that frame; remove only verified leading metadata.
async function* frames(body) {
  let prefix = Buffer.alloc(0),
    started = false;
  for await (const chunk of body) {
    if (started) {
      yield chunk;
      continue;
    }
    prefix = Buffer.concat([prefix, Buffer.from(chunk)]);
    while (
      prefix.length >= 8 &&
      (prefix.readUInt32LE(0) & 0xfffffff0) === 0x184d2a50
    ) {
      const size = 8 + prefix.readUInt32LE(4);
      if (prefix.length < size) break;
      prefix = prefix.subarray(size);
    }
    if (prefix.length >= 4 && prefix.readUInt32LE(0) === 0xfd2fb528) {
      started = true;
      yield prefix;
    }
  }
}
const input = Readable.from(frames(response.body));
const decoded = input.pipe(createZstdDecompress());
input.on("error", () => {});
decoded.on("error", () => {});
const reader = createInterface({ input: decoded, crlfDelay: Infinity });
const bins = Array.from({ length: 6 }, () => []);
let scanned = 0;
for await (const row of reader) {
  if (row.startsWith("PuzzleId")) continue;
  const [id, before, moves, rawRating, , popularity, plays, themes, originUrl] =
    row.split(",");
  scanned++;
  const rating = +rawRating;
  const bin = Math.max(0, Math.min(5, Math.floor((rating - 400) / 400)));
  if (
    rating >= 400 &&
    rating < 2800 &&
    +popularity >= 80 &&
    +plays >= 100 &&
    bins[bin].length < 600
  ) {
    try {
      const game = new Chess(before);
      const line = moves.split(" ");
      game.move(line.shift());
      const fen = game.fen();
      for (const move of line) game.move(move);
      if (line.length)
        bins[bin].push({
          id,
          fen,
          line,
          rating,
          themes: themes.split(" "),
          source: "lichess",
          originUrl,
        });
    } catch {
      /* Skip malformed upstream records. */
    }
  }
  if (bins.every((bin) => bin.length === 600) || scanned >= 100000) break;
}
reader.close();
input.unpipe(decoded);
input.destroy();
decoded.destroy();
controller.abort();
const puzzles = bins.flat();
if (puzzles.length < 3000)
  throw new Error(`Only ${puzzles.length} puzzles selected`);
await mkdir("public/data", { recursive: true });
const bytes = gzipSync(JSON.stringify(puzzles), { level: 9 });
await writeFile("public/data/lichess-puzzles.json.gz", bytes);
const manifest = {
  source,
  attribution: "Lichess puzzle database",
  license: "CC0-1.0",
  licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
  documentation: "https://database.lichess.org/#puzzles",
  retrieved: new Date().toISOString(),
  count: puzzles.length,
  scanned,
  selection:
    "First 600 valid puzzles per 400-point rating band, 400–2799, popularity >=80, plays >=100; streaming source order.",
  ratingBins: bins.map((bin, i) => ({
    min: 400 + i * 400,
    max: 799 + i * 400,
    count: bin.length,
  })),
  bytes: bytes.length,
  sha256: createHash("sha256").update(bytes).digest("hex"),
};
await writeFile(
  "public/data/puzzles-manifest.json",
  JSON.stringify(manifest, null, 2),
);
console.log(JSON.stringify(manifest));
