// `npm run dev`: the game server and the Vite site together. Ctrl+C stops both.
import { spawn } from "node:child_process";
// Only simple flags like "--port 5173" are passed through to Vite.
const extra = process.argv.slice(2).filter((a) => /^[\w.:=-]+$/.test(a)).join(" ");
const run = (cmd) => spawn(cmd, { stdio: "inherit", shell: true });
const children = [run("npm run server"), run(`npm run dev:site -- ${extra}`.trim())];
const stop = () => {
  for (const c of children) c.kill();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
for (const c of children) c.on("exit", (code) => code && stop());
