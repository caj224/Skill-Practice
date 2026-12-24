// Turns content/templates.json into ready-made questions in content/variants.json.
//   {=expr} a number   {+expr} a number with its sign   {2:expr} two decimals
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { evaluate } from "./checks.mjs";
import { ROOT } from "./load-content.mjs";

const substitute = (expr, values) =>
  expr.replace(/\b[a-z]\b/g, (k) => { if (!(k in values)) throw new Error(`unknown parameter ${k}`); return `(${values[k]})`; });
const number = (n) => Number(n.toFixed(6)).toLocaleString("en-US", { maximumFractionDigits: 6 }).replace("-", "−");

export function expand(templates) {
  return templates.flatMap(({ params, check, ...t }) => {
    const names = Object.keys(params);
    const count = params[names[0]].length;
    if (names.some((n) => params[n].length !== count)) throw new Error(`${t.id}: parameter lists differ in length`);
    return Array.from({ length: count }, (_, i) => {
      const values = Object.fromEntries(names.map((n) => [n, params[n][i]]));
      const fill = (s) => s.replace(/\{(=|\+|2:)([^}]+)\}/g, (_, kind, expr) => {
        const n = evaluate(substitute(expr, values));
        return kind === "2:" ? n.toFixed(2) : kind === "+" && n > 0 ? `+${number(n)}` : number(n);
      });
      return { ...t, id: `${t.id}-${i + 1}`, family: t.id, stem: fill(t.stem),
        choices: t.choices.map((c) => ({ text: fill(c.text), why: fill(c.why) })), answer: 0,
        check: substitute(check, values), intuition: fill(t.intuition) };
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const out = expand(JSON.parse(readFileSync(join(ROOT, "templates.json"), "utf8")));
  writeFileSync(join(ROOT, "variants.json"), `[\n${out.map((q) => JSON.stringify(q)).join(",\n")}\n]\n`);
  console.log(`${out.length} variants written`);
}
