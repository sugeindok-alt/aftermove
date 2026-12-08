/* Copy this PC's accounts, Pro codes and backups (server-data/) into the
   online database, so everyone keeps their account when the site moves to
   Render. Run once, before people start using the online site:
     npm run copy-data-to-db
   Needs database-url.txt (or DATABASE_URL). Documents already in the database
   are left alone unless you add --overwrite. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { FileBlobs, listDataFiles, PgBlobs } from "../server/blobs";

const urlFile = path.join(process.cwd(), "database-url.txt");
const url = process.env.DATABASE_URL || (existsSync(urlFile) ? readFileSync(urlFile, "utf8").trim() : "");
if (!url) {
  console.error("Put the database connection string in database-url.txt first.");
  process.exit(1);
}
const dir = path.dirname(process.env.DATA_FILE || path.join(process.cwd(), "server-data", "users.json"));
const overwrite = process.argv.includes("--overwrite");
const files = new FileBlobs(dir);
const db = await PgBlobs.open(url);
let copied = 0,
  skipped = 0;
for (const name of listDataFiles(dir)) {
  if (db.get(name) !== undefined && !overwrite) {
    skipped++;
    continue;
  }
  db.set(name, files.get(name)!);
  copied++;
}
await db.close();
console.log(`Copied ${copied} documents to the database${skipped ? `, skipped ${skipped} already there (use --overwrite to replace)` : ""}.`);
