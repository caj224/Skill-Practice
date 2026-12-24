import { check } from "./checks.mjs";
import { loadRaw } from "./load-content.mjs";

const raw = loadRaw();
const { errors, warnings } = check(raw);
const drafts = warnings.filter((w) => w.includes(": draft,"));
for (const w of warnings) if (!drafts.includes(w)) console.warn(`warning  ${w}`);
if (drafts.length) console.warn(`warning  ${drafts.length} drafts hidden from the app: ${drafts.map((d) => d.split(":")[0]).join(", ")}`);
for (const e of errors) console.error(`ERROR    ${e}`);
const n = raw.units.reduce((s, u) => s + u.questions.length, 0);
console.log(`${n} questions checked: ${errors.length} errors, ${warnings.length} warnings`);
process.exit(errors.length ? 1 : 0);
