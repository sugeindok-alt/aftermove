import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import path from "node:path";
const entry = process.argv[2];
if (!entry) throw new Error("Expected a local TypeScript entry point");
await mkdir(".calibration", { recursive: true });
const file = path.resolve(".calibration", path.basename(entry, ".ts") + ".mjs");
await build({
  entryPoints: [entry],
  outfile: file,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  define: { "import.meta.env.BASE_URL": '"/"' },
  // The Postgres client is CommonJS with dynamic requires: load it from node_modules.
  external: ["pg", "@neondatabase/serverless", "ws"],
  logLevel: "error",
});
process.argv.splice(2, 1);
await import(pathToFileURL(file).href);
