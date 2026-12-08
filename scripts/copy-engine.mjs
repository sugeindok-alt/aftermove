import { mkdir, copyFile } from "node:fs/promises";
const target = new URL("../public/engine/", import.meta.url);
await mkdir(target, { recursive: true });
for (const file of [
  "stockfish-19-lite.js",
  "stockfish-19-lite.wasm",
  "stockfish-19-lite-single.js",
  "stockfish-19-lite-single.wasm",
  // The optional "Max" engine: full Stockfish 19 network.
  "stockfish-19.js",
  "stockfish-19.wasm",
  "stockfish-19-single.js",
  "stockfish-19-single.wasm",
  "Copying.txt",
]) {
  await copyFile(
    new URL(
      "../node_modules/stockfish/" +
        (file === "Copying.txt" ? "" : "bin/") +
        file,
      import.meta.url,
    ),
    new URL(file, target),
  );
}
console.log("Installed Stockfish 19 Lite and Full: threaded + single-thread fallback.");
const licenses = new URL("../public/licenses/", import.meta.url);
await mkdir(licenses, { recursive: true });
for (const pkg of [
  "react",
  "react-dom",
  "chess.js",
  "react-chessboard",
  "lucide-react",
  "tailwindcss",
  "fflate",
]) {
  await copyFile(
    new URL(`../node_modules/${pkg}/LICENSE`, import.meta.url),
    new URL(`${pkg}.txt`, licenses),
  );
}
await copyFile(
  new URL("../LICENSE", import.meta.url),
  new URL("Aftermove-GPL-3.0.txt", licenses),
);
