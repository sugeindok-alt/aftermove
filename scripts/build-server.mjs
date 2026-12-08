// Bundle the TypeScript game server into .server/server.mjs (ws and chess.js stay in node_modules).
import { build } from "esbuild";
import path from "node:path";
export const outfile = path.resolve(".server", "server.mjs");
await build({
  entryPoints: ["server/index.ts"],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  packages: "external",
  logLevel: "error",
});
