import { CONFIG } from "../config.js";

// cards:     { conceptId: time its card was first read }
// log:       [{ q, c, ok, a, t, n, easy }]  n = served as new material, easy = answered in girlfriend mode
// easy:      girlfriend mode is on
// testedOut: { unitId: time passed }, testTried: { unitId: time of the last failed try }
// retries:   [{ c, at }]  bring concept c back once the log is `at` long
// vocab:     the vocabulary log, kept apart (see vocab.js); vocabItem: the term on screen
// cases:     { caseId: saved run } (see cases.js)
// current:   the item on screen; test: a test-out in progress
export const emptyState = () => ({
  v: 2, cards: {}, log: [], reports: [], testedOut: {}, testTried: {}, retries: [], current: null, test: null, vocab: [], vocabItem: null, cases: {}, easy: false, theme: "auto",
});

export const dayKey = (t) => { const d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
export const daysLater = (t, n) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };

// Replays the log into one record per concept:
// { seen, attempts, accuracy, passed, everPassed, mastered, everMastered, step, due }
// `due` is null until the concept is passed; from then on it is on the review schedule.
export function analyze(content, state, cfg = CONFIG) {
  const map = {};
  for (const c of content.concepts) {
    map[c.id] = { seen: !!state.cards[c.id], attempts: 0, recent: [], days: new Set(), accuracy: 0,
      passed: false, everPassed: false, mastered: false, everMastered: false, step: 0, due: null };
  }
  const last = cfg.reviewDays.length - 1;
  const tests = Object.entries(state.testedOut).map(([unit, t]) => ({ t, unit }));
  const events = [...state.log, ...tests].sort((a, b) => a.t - b.t);
  for (const e of events) {
    if (e.unit) {
      for (const c of content.unitById[e.unit]?.concepts ?? []) {
        const r = map[c.id];
        Object.assign(r, { seen: true, tested: true, passed: true, everPassed: true, mastered: true, everMastered: true,
          step: Math.max(r.step, cfg.testOut.step) });
        r.due = daysLater(e.t, cfg.reviewDays[r.step]);
      }
      continue;
    }
    const r = map[e.c];
    if (!r) continue;
    r.attempts++;
    r.days.add(dayKey(e.t));
    r.recent = [...r.recent, e.ok].slice(-Math.max(cfg.mastery.attempts, cfg.pass.window));
    const right = (n) => r.recent.slice(-n).filter(Boolean).length;
    r.accuracy = right(cfg.mastery.attempts) / Math.min(r.recent.length, cfg.mastery.attempts);
    const wasPassed = r.passed;
    // A test-out counts as a pass until a miss puts the concept back to the normal rule.
    if (!e.ok) r.tested = false;
    r.passed = r.tested || right(cfg.pass.window) >= cfg.pass.correct;
    r.everPassed ||= r.passed;
    const full = r.attempts >= cfg.mastery.attempts && r.days.size >= cfg.mastery.days;
    r.mastered = r.tested || (full && r.accuracy >= cfg.mastery.accuracy);
    r.everMastered ||= r.mastered;

    if (!r.passed) { r.due = null; r.step = 0; }
    else if (!wasPassed) { r.step = 0; r.due = daysLater(e.t, cfg.reviewDays[0]); }
    else if (!e.ok) { r.step = Math.max(0, r.step - cfg.missSteps); r.due = daysLater(e.t, cfg.reviewDays[r.step]); }
    else if (e.t >= r.due) { r.step = Math.min(last, r.step + 1); r.due = daysLater(e.t, cfg.reviewDays[r.step]); }
    // Correct but early: extra practice, so the schedule stays put.
  }
  return map;
}

// Units open on passing; mastery is a separate, slower goal. Nothing locks again once
// opened, even if accuracy slips or a unit's requirements change later.
export const unitPassed = (content, stats, id) => content.unitById[id].concepts.every((c) => stats[c.id].everPassed);
export const unitMastered = (content, stats, id) => content.unitById[id].concepts.every((c) => stats[c.id].everMastered);
export const unitOpen = (content, stats, id) =>
  content.unitById[id].requires.every((r) => unitPassed(content, stats, r)) || content.unitById[id].concepts.some((c) => stats[c.id].seen);
export const conceptOpen = (content, stats, c) =>
  stats[c.id].seen || (unitOpen(content, stats, c.unit) && c.prerequisites.every((p) => stats[p].everPassed));

export function statusOf(content, stats, c) {
  const r = stats[c.id];
  if (r.mastered) return "mastered";
  if (r.passed) return "passed";
  if (r.seen) return "learning";
  return conceptOpen(content, stats, c) ? "ready" : "locked";
}

// Combine two saved copies without losing answers from either.
export function mergeStates(a, b) {
  const union = (x, y) => {
    const seen = new Map();
    for (const e of [...x, ...y]) seen.set(`${e.q}|${e.t}`, e);
    return [...seen.values()].sort((m, n) => m.t - n.t);
  };
  const pick = (x, y, f) => {
    const out = { ...x };
    for (const [id, t] of Object.entries(y)) out[id] = id in out ? f(t, out[id]) : t;
    return out;
  };
  const cases = pick(a.cases, b.cases, (y, x) => {
    const [first, second] = [x, y].sort((m, n) => (n.done?.t ?? 0) - (m.done?.t ?? 0));
    return { ...x, done: first.done ?? second.done ?? null };
  });
  return { ...a, cases, log: union(a.log, b.log), vocab: union(a.vocab, b.vocab), reports: union(a.reports, b.reports), retries: [],
    cards: pick(a.cards, b.cards, Math.min), testedOut: pick(a.testedOut, b.testedOut, Math.min),
    testTried: pick(a.testTried, b.testTried, Math.max) };
}

// Accepts parsed JSON from storage or a backup, including the first version's.
// Returns null if it isn't ours.
export function readState(data) {
  if (!data || typeof data !== "object" || !Array.isArray(data.log)) return null;
  const okEntry = (e) => e && typeof e.q === "string" && Number.isFinite(e.t);
  const times = (o) => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).filter(([, t]) => Number.isFinite(t)));
  return {
    ...emptyState(),
    cards: times(data.cards), testedOut: times(data.testedOut), testTried: times(data.testTried),
    log: data.log.filter((e) => okEntry(e) && typeof e.c === "string" && typeof e.ok === "boolean"),
    vocab: Array.isArray(data.vocab) ? data.vocab.filter((e) => okEntry(e) && typeof e.d === "string" && typeof e.ok === "boolean") : [],
    vocabItem: data.vocabItem && typeof data.vocabItem === "object" ? data.vocabItem : null,
    cases: Object.fromEntries(Object.entries(data.cases && typeof data.cases === "object" ? data.cases : {})
      .filter(([, r]) => r && Array.isArray(r.items) && Number.isInteger(r.pos))),
    reports: Array.isArray(data.reports) ? data.reports.filter(okEntry) : [],
    retries: Array.isArray(data.retries) ? data.retries.filter((r) => r && typeof r.c === "string" && Number.isFinite(r.at)) : [],
    current: data.current && typeof data.current === "object" ? data.current : null,
    test: data.test && Array.isArray(data.test.items) ? data.test : null,
    easy: data.easy === true,
    theme: ["light", "dark"].includes(data.theme) ? data.theme : "auto",
  };
}
