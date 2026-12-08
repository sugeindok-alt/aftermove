import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { zipSync } from "fflate";
const root = fileURLToPath(new URL("../", import.meta.url));
const files = {};
const excluded = new Set([
  "node_modules",
  "dist",
  ".git",
  ".openai",
  "public/source",
  "public/engine",
  "public/licenses",
  ".calibration",
  ".server",
  "server-data",
  "calibration",
]);
async function collect(dir = "") {
  for (const entry of await readdir(path.join(root, dir), {
    withFileTypes: true,
  })) {
    const relative = [dir, entry.name].filter(Boolean).join("/");
    if (
      excluded.has(relative) ||
      entry.name.endsWith(".tsbuildinfo") ||
      entry.name.endsWith(".tar.gz")
    )
      continue;
    if (entry.isDirectory()) await collect(relative);
    else
      files[`aftermove/${relative}`] = new Uint8Array(
        await readFile(path.join(root, relative)),
      );
  }
}
await collect();
await mkdir(path.join(root, "public/source"), { recursive: true });
await writeFile(
  path.join(root, "public/source/aftermove-source.zip"),
  zipSync(files, { level: 6 }),
);
console.log(
  `Packaged ${Object.keys(files).length} source files with licenses and lockfile.`,
);
