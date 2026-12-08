// Bundle the TypeScript game server with esbuild and run it.
import { pathToFileURL } from "node:url";
const { outfile } = await import("./build-server.mjs");
await import(pathToFileURL(outfile).href);
