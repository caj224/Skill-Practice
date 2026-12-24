// Record a finished review: node scripts/review.mjs verified id [id...]
//                          node scripts/review.mjs flagged id "what is uncertain"
// "all" stands for every draft. Run only after checking answers against the source.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, hashOf, loadRaw } from "./load-content.mjs";

const [status, ...rest] = process.argv.slice(2);
const { units, variants, cases, reviews } = loadRaw();
const questions = [...units.flatMap((u) => u.questions), ...variants, ...cases.flatMap((c) => c.steps)];
const ids = status === "flagged" ? rest.slice(0, 1)
  : rest[0] === "all" ? questions.filter((q) => !reviews[q.id]).map((q) => q.id) : rest;
if (!["verified", "flagged"].includes(status) || !ids.length || (status === "flagged" && !rest[1])) {
  console.error("usage: review.mjs verified <id...|all>  |  review.mjs flagged <id> <note>");
  process.exit(1);
}
for (const id of ids) {
  const q = questions.find((x) => x.id === id);
  if (!q) { console.error(`no question ${id}`); process.exit(1); }
  reviews[id] = { status, hash: hashOf(q), on: new Date().toISOString().slice(0, 10), ...(status === "flagged" && { note: rest[1] }) };
}
writeFileSync(join(ROOT, "reviews.json"), JSON.stringify(reviews, null, 1) + "\n");
console.log(`${ids.length} marked ${status}`);
