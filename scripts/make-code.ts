/* Make Aftermove Pro codes to hand out.
   npm run make-code                 → one code, 30 days (Pro, one month)
   npm run make-code -- life         → Lifetime Pro
   npm run make-code -- 365          → 365 days
   npm run make-code -- 30 5         → five codes, 30 days each
   npm run make-code -- list         → every code and who used it

   Where the codes go:
   - database-url.txt in the project folder (or DATABASE_URL) → the online
     site's database (Render), so codes work there right away;
   - otherwise server-data/codes.json, for the site running on this PC. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { Codes } from "../server/plans";
import { openBlobs, PgBlobs } from "../server/blobs";

const urlFile = path.join(process.cwd(), "database-url.txt");
const url =
  process.env.DATABASE_URL || (existsSync(urlFile) ? readFileSync(urlFile, "utf8").trim() : "") || undefined;
const dataFile = process.env.DATA_FILE || path.join(process.cwd(), "server-data", "users.json");
const blobs = await openBlobs(path.dirname(dataFile), url);
const codes = new Codes(blobs);
console.log(`Codes are stored in: ${blobs.kind === "postgres" ? "the online database" : path.dirname(dataFile)}\n`);
const [first = "30", second = "1"] = process.argv.slice(2);

if (first === "list") {
  const all = Object.entries(codes.read());
  if (!all.length) console.log("No codes yet.");
  for (const [code, c] of all)
    console.log(
      `${code}  ${c.days === null ? "lifetime" : c.days + " days"}  used ${c.usedBy.length}/${c.maxUses}  made ${c.created.slice(0, 10)}`,
    );
} else {
  const days = first === "life" || first === "lifetime" ? null : Number(first);
  const count = Math.max(1, Math.min(50, Number(second) || 1));
  if (days !== null && (!Number.isFinite(days) || days < 1 || days > 3650)) {
    console.error("Days must be a number from 1 to 3650, or 'life'.");
    process.exit(1);
  }
  console.log(`Aftermove ${days === null ? "Lifetime" : `Pro (${days} days)`} codes, one person each:\n`);
  for (let i = 0; i < count; i++) console.log("  " + codes.create(days));
  console.log("\nThe person logs in on the site, opens Plans, and types the code.");
}
if (blobs instanceof PgBlobs) await blobs.close();
