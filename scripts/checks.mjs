import { hashOf } from "./load-content.mjs";

const TYPES = ["choice", "true-false", "match", "bigger", "effect", "chart", "flaw", "verdict"];

export function parseNumber(text) {
  const m = text.replace(/−/g, "-").replace(/,/g, "").match(/([+-]?)\$?(\d+(?:\.\d+)?)(?:\/(\d+))?/);
  if (!m) return null;
  return (m[1] === "-" ? -1 : 1) * (Number(m[2]) / (m[3] ? Number(m[3]) : 1));
}
const isNumeric = (t) => /^[+−-]?\$?[\d.,]+(\/\d+)?%?$/.test(t);

export function evaluate(expr) {
  if (!/^[\d\s.+\-*/()]*$/.test(expr.replace(/Math\.sqrt/g, ""))) throw new Error("unsafe expression");
  return Function(`return (${expr})`)();
}

export function findCycle(concepts) {
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const mark = new Map();
  const visit = (id, path) => {
    if (mark.get(id) === "done") return null;
    if (mark.get(id) === "open") return [...path, id];
    mark.set(id, "open");
    for (const p of byId.get(id)?.prerequisites ?? []) {
      const found = visit(p, [...path, id]);
      if (found) return found;
    }
    mark.set(id, "done");
    return null;
  };
  for (const c of concepts) { const f = visit(c.id, []); if (f) return f; }
  return null;
}

export function check({ tracks, units, variants = [], cases = [], terms, sources, reviews }) {
  const errors = [], warnings = [];
  const err = (id, msg) => errors.push(`${id}: ${msg}`);
  const concepts = units.flatMap((u) => u.concepts);
  const questions = [...units.flatMap((u) => u.questions), ...variants, ...cases.flatMap((c) => c.steps)];
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const text = (v) => typeof v === "string" && v.trim().length > 0;

  const ids = new Set();
  for (const x of [...units, ...concepts, ...cases, ...questions]) {
    if (!text(x.id)) err("?", "missing id"); else if (ids.has(x.id)) err(x.id, "duplicate id");
    ids.add(x.id);
  }
  const listed = tracks.flatMap((t) => t.units.map((u) => [u, t.id]));
  for (const [id, track] of listed) if (units.find((u) => u.id === id)?.track !== track) err(id, `not a unit of ${track}`);
  for (const u of units) if (!listed.some(([id]) => id === u.id)) err(u.id, "not listed in tracks.json");

  for (const c of concepts) {
    for (const p of c.prerequisites) if (!byId.has(p)) err(c.id, `unknown prerequisite ${p}`);
    for (const k of ["definition", "example", "trader"]) if (!text(c.card?.[k])) err(c.id, `card is missing ${k}`);
    if (!questions.some((q) => q.concept === c.id)) err(c.id, "has no questions");
  }
  const cycle = findCycle(concepts);
  if (cycle) { err(cycle[0], `prerequisite cycle ${cycle.join(" > ")}`); return { errors, warnings }; }

  // Units reuse the same cycle check, treating "requires" as their prerequisites.
  for (const u of units) for (const r of u.requires ?? []) if (!units.some((x) => x.id === r)) err(u.id, `requires unknown unit ${r}`);
  const unitCycle = findCycle(units.map((u) => ({ id: u.id, prerequisites: u.requires ?? [] })));
  if (unitCycle) { err(unitCycle[0], `unit cycle ${unitCycle.join(" > ")}`); return { errors, warnings }; }

  // What has been taught by the time a concept is reached: itself, its prerequisites,
  // and everything in the units its own unit requires.
  const unitOf = new Map(units.flatMap((u) => u.concepts.map((c) => [c.id, u])));
  const known = (id, set = new Set()) => {
    if (!set.has(id)) { set.add(id); for (const p of byId.get(id)?.prerequisites ?? []) known(p, set);
      for (const r of unitOf.get(id)?.requires ?? []) for (const c of units.find((u) => u.id === r).concepts) known(c.id, set); }
    return set;
  };
  const matchers = terms.map((t) => {
    return { ...t, res: t.match.map((m) => new RegExp(m, "i")) };
  });
  // A case may use whatever is taught by any concept it lists.
  const caseOf = new Map(cases.flatMap((c) => c.steps.map((s) => [s.id, c])));
  const checkTerms = (id, concept, strings) => {
    const ok = new Set((caseOf.get(id)?.uses ?? [concept]).flatMap((c) => [...known(c)]));
    for (const t of matchers) {
      if (![t.concept, ...(t.also ?? [])].some((c) => ok.has(c)) && strings.some((s) => t.res.some((r) => r.test(s)))) err(id, `uses "${t.term}" before it is introduced`);
    }
  };
  // `also` lists other concepts whose cards define the same term from scratch.
  for (const t of matchers) for (const id of [t.concept, ...(t.also ?? [])]) {
    const card = byId.get(id)?.card;
    if (!card) err(t.id, `unknown concept ${id}`);
    else if ( !t.res.some((r) => r.test(Object.values(card).join(" ")))) err(t.id, "not on its concept's card");
  }
  // Vocabulary mode quizzes on these directly, so each meaning must point to one term only.
  const meanings = new Map(), termIds = new Set();
  for (const t of terms) {
    if (termIds.has(t.id)) err(t.id, "duplicate term id");
    termIds.add(t.id);
    if (!text(t.term) || !text(t.definition)) { err(t.id, "missing term or definition"); continue; }
    for (const s of [t.term, t.definition].map((x) => x.toLowerCase())) {
      if (meanings.has(s)) err(t.id, `same wording as ${meanings.get(s)}`);
      meanings.set(s, t.id);
    }
    if (t.definition.toLowerCase().includes(t.term.toLowerCase())) err(t.id, "definition contains its own term");
    for (const n of t.near ?? []) if (n === t.id || !terms.some((x) => x.id === n)) err(t.id, `unknown near term ${n}`);
  }
  for (const c of concepts) checkTerms(c.id, c.id, [c.title, ...Object.values(c.card)]);

  for (const c of cases) {
    if (!text(c.title)) err(c.id, "missing title");
    const unknown = c.uses.filter((u) => !byId.has(u));
    if (unknown.length) { err(c.id, `uses unknown concept ${unknown.join(", ")}`); return { errors, warnings }; }
    if (c.steps.length < 4 || c.steps.length > 6) err(c.id, "needs 4 to 6 steps");
    c.steps.forEach((s, i) => {
      if (!text(s.context)) err(s.id, "missing context");
      if (!c.uses.includes(s.concept)) err(s.id, `tests ${s.concept}, which its case doesn't list`);
      const last = i === c.steps.length - 1;
      if ((s.type === "verdict") !== last) err(s.id, "a case ends with its only verdict");
      if (last && s.choices.map((x) => x.text.split(":")[0]).join() !== "Keep,Fix,Kill") err(s.id, "a verdict offers Keep, Fix and Kill");
    });
  }
  const seen = new Map();
  let longest = 0, counted = 0;
  for (const q of questions) {
    if (!byId.has(q.concept)) { err(q.id, `unknown concept ${q.concept}`); continue; }
    if (!TYPES.includes(q.type)) err(q.id, `unknown type ${q.type}`);
    if (![1, 2, 3].includes(q.difficulty)) err(q.id, "difficulty must be 1 to 3");
    if (!sources[q.source]) err(q.id, `unknown source ${q.source}`);
    for (const k of ["stem", "intuition"]) if (!text(q[k])) err(q.id, `missing ${k}`);
    const strings = [q.stem, q.intuition, ...(q.context ? [q.context] : [])];

    if (q.type === "match") {
      if (!(q.pairs?.length >= 3)) { err(q.id, "needs at least 3 pairs"); continue; }
      for (const k of ["term", "definition"]) {
        if (!q.pairs.every((p) => text(p[k]))) err(q.id, `a pair is missing its ${k}`);
        if (new Set(q.pairs.map((p) => p[k])).size !== q.pairs.length) err(q.id, `repeats a ${k}`);
      }
      strings.push(...q.pairs.flatMap((p) => [p.term, p.definition]));
    } else {
      const ch = q.choices ?? [];
      if (ch.length < 2) { err(q.id, "needs at least 2 choices"); continue; }
      if (!Number.isInteger(q.answer) || !ch[q.answer]) { err(q.id, "needs exactly one valid answer"); continue; }
      if (!ch.every((c) => text(c.text) && text(c.why))) err(q.id, "every choice needs text and an explanation");
      if (new Set(ch.map((c) => c.text.toLowerCase())).size !== ch.length) err(q.id, "repeats a choice");
      strings.push(...ch.flatMap((c) => [c.text, c.why]));
      const right = ch[q.answer].text;
      const wrong = ch.filter((_, i) => i !== q.answer).map((c) => c.text);
      if (isNumeric(right)) {
        if (!q.check) err(q.id, "numeric answer has no check");
        if (wrong.some((w) => isNumeric(w) && Math.abs(parseNumber(w) - parseNumber(right)) < 1e-9)) err(q.id, "two choices have the same value");
      }
      if (q.check) {
        const want = evaluate(q.check), got = parseNumber(right);
        if (got === null || Math.abs(want - got) > 1e-6) err(q.id, `answer "${right}" but check gives ${want}`);
      }
      if (q.type !== "true-false") {
        const max = Math.max(...wrong.map((w) => w.length));
        if (right.length > max * 1.5 && right.length - max > 12) err(q.id, "correct answer stands out by length");
        if (!isNumeric(right)) { counted++; if (right.length > max) longest++; }
      }
    }
    if (q.type === "chart" && !(q.chart?.alt && q.chart.series?.length)) err(q.id, "chart is missing data or alt text");
    if (q.chart?.kind === "bars" && q.chart.labels?.length !== q.chart.series[0].values.length) err(q.id, "chart labels don't match its bars");
    if (q.chart) for (const s of q.chart.series) if (s.values.length !== q.chart.series[0].values.length) err(q.id, "chart series differ in length");

    checkTerms(q.id, q.concept, strings);
    const key = `${q.stem}|${(q.choices ?? q.pairs).map((c) => c.text ?? c.term).sort().join("|")}`.toLowerCase();
    if (seen.has(key)) err(q.id, `duplicate of ${seen.get(key)}`);
    seen.set(key, q.id);

    const r = reviews[q.id];
    if (!r) warnings.push(`${q.id}: draft, hidden from the app`);
    else if (r.status === "flagged") warnings.push(`${q.id}: flagged, hidden from the app: ${r.note}`);
    else if (r.status !== "verified") err(q.id, `unknown review status ${r.status}`);
    else if (r.hash !== hashOf(q)) err(q.id, "changed since it was reviewed");
  }
  if (counted && longest / counted > 0.45) warnings.push(`the correct answer is the longest choice in ${longest} of ${counted} worded questions`);
  return { errors, warnings };
}
