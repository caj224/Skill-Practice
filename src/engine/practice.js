import { CONFIG } from "../config.js";
import { analyze, conceptOpen, dayKey } from "./progress.js";

export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// How hard the next question on a concept should be: up a step after a right
// answer, down a step after a miss. Girlfriend mode climbs far more slowly. Each mode
// counts only its own answers, so switching never makes the other one jump.
export function targetLevel(log, conceptId, easy = false, cfg = CONFIG) {
  const per = easy ? cfg.easy.perLevel : 1;
  let points = 0;
  for (const e of log) if (e.c === conceptId && !!e.easy === easy) points = Math.max(0, Math.min(2 * per, points + (e.ok ? 1 : -per)));
  return 1 + Math.floor(points / per);
}

// Girlfriend mode: nothing above the target level, unless that leaves too few kinds to rotate.
function easiest(list, target, cfg) {
  const kinds = new Set();
  return [...list].sort((a, b) => a.difficulty - b.difficulty).filter((q) => {
    if (q.difficulty > target && kinds.size >= cfg.easy.minKinds && !kinds.has(q.family)) return false;
    kinds.add(q.family);
    return true;
  });
}

// Kinds of question never seen come first (number variants share a family), closest to
// the target level. Once all are seen, the half seen most recently sits out.
export function pickQuestion(content, log, conceptId, easy = false, cfg = CONFIG) {
  const target = targetLevel(log, conceptId, easy, cfg);
  const live = content.live[conceptId] ?? [];
  const all = easy ? easiest(live, target, cfg) : live;
  const byFamily = {}, byId = {};
  for (const e of log) {
    byId[e.q] = e.t;
    const f = content.questionById[e.q]?.family;
    if (f) byFamily[f] = e.t;
  }
  const at = (o, k) => o[k] ?? 0;
  const families = [...new Set(all.map((q) => q.family))].sort((a, b) => at(byFamily, a) - at(byFamily, b));
  const unseen = families.filter((f) => !byFamily[f]);
  const allowed = new Set(unseen.length ? unseen : families.slice(0, Math.ceil(families.length / 2)));
  const off = (q) => Math.abs(q.difficulty - target);
  return all.filter((q) => allowed.has(q.family)).sort((a, b) =>
    off(a) - off(b) || at(byFamily, a.family) - at(byFamily, b.family) || at(byId, a.id) - at(byId, b.id) || b.difficulty - a.difficulty)[0] ?? null;
}

// Presentation order is stored with the item, so it looks the same after a reload.
export function present(q, rng = Math.random) {
  const order = [...Array((q.pairs ?? q.choices).length).keys()];
  return { kind: "question", id: q.id, concept: q.concept, answered: null,
    order: ["true-false", "verdict"].includes(q.type) ? order : shuffle(order, rng) };
}

// Decide what comes next, forever. scope is "all" or a unit id.
export function nextItem(content, state, scope = "all", now = Date.now(), rng = Math.random, cfg = CONFIG) {
  const { log } = state;
  const stats = analyze(content, state, cfg);
  const pool = content.concepts.filter((c) =>
    (scope === "all" || c.unit === scope) && content.live[c.id] && conceptOpen(content, stats, c));
  const seen = pool.filter((c) => stats[c.id].seen);
  const last = log.at(-1)?.c;
  const lastAt = {};
  for (const e of log) lastAt[e.c] = e.t;
  // Avoid asking the same concept twice in a row, then take the one left longest.
  const choose = (list) => {
    const other = list.filter((c) => c.id !== last);
    return (other.length ? other : list).reduce((a, b) => ((lastAt[b.id] ?? 0) < (lastAt[a.id] ?? 0) ? b : a));
  };
  const ask = (c, extra) => ({ scope, ...present(pickQuestion(content, log, c.id, state.easy, cfg), rng), ...extra });

  const retry = state.retries.find((r) => r.at <= log.length && seen.some((c) => c.id === r.c));
  if (retry) return ask(content.conceptById[retry.c], { retry: true });

  const learning = seen.filter((c) => !stats[c.id].passed);
  const solid = seen.filter((c) => stats[c.id].passed);
  const due = solid.filter((c) => stats[c.id].due <= now);
  const seenIn = (track) => seen.filter((c) => c.track === track).length;
  const fresh = due.length > cfg.mix.backlog ? []
    : content.tracks.map((t) => pool.find((c) => c.track === t.id && !stats[c.id].seen)).filter(Boolean)
      .sort((a, b) => seenIn(a.track) - seenIn(b.track));
  // One idea at a time: quiz the last new card before showing another.
  const canIntroduce = fresh.length > 0 && learning.length < cfg.mix.learning && learning.every((c) => stats[c.id].attempts > 0);

  const recent = log.slice(-cfg.mix.window).filter((e) => dayKey(e.t) === dayKey(now));
  const share = recent.length ? recent.filter((e) => e.n).length / recent.length : 0;
  const wanted = due.length ? cfg.mix.newShare : cfg.mix.idleNewShare;
  const notLast = (list) => list.some((c) => c.id !== last);
  // If the only review due was just asked, any other passed concept makes a better filler.
  const review = notLast(due) || !notLast(solid) ? (due.length ? due : solid) : solid;
  const hasNew = learning.length > 0 || canIntroduce;
  let goNew = hasNew && (!review.length || share < wanted);
  // Switch sides rather than ask the same concept twice in a row.
  const newVaries = canIntroduce || notLast(learning);
  if (goNew && !newVaries && notLast(review)) goNew = false;
  else if (!goNew && !notLast(review) && newVaries) goNew = true;
  if (goNew) return canIntroduce ? { scope, kind: "card", concept: fresh[0].id } : ask(choose(learning), { n: true });
  return review.length ? ask(choose(review), {}) : null;
}

// Record an answer. Everything is saved immediately, so leaving loses nothing.
export function answer(content, state, result, now = Date.now(), cfg = CONFIG) {
  const item = state.current;
  if (item?.kind !== "question" || item.answered) return state;
  const c = item.concept;
  const entry = { q: item.id, c, ok: result.ok, a: result.a, t: now, ...(item.n && { n: true }), ...(state.easy && { easy: true }) };
  const log = [...state.log, entry];
  let retries = item.retry ? state.retries.filter((r) => r.c !== c) : state.retries;
  if (!result.ok) {
    const add = (id, at) => { if (!retries.some((r) => r.c === id)) retries = [...retries, { c: id, at }]; };
    add(c, log.length + cfg.retryGap);
    const recent = log.filter((e) => e.c === c).slice(-cfg.relapse.window);
    if (recent.filter((e) => !e.ok).length >= cfg.relapse.misses) {
      // Struggling: go back to the shakiest thing this concept is built on.
      const stats = analyze(content, { ...state, log }, cfg);
      const [weakest] = [...content.conceptById[c].prerequisites].sort((a, b) => stats[a].accuracy - stats[b].accuracy);
      if (weakest) add(weakest, log.length + 1);
    }
  }
  return { ...state, log, retries, current: { ...item, answered: result } };
}

// Drop the question on screen so the next one already fits the mode.
export const setEasy = (state, easy) => ({ ...state, easy, current: null });

export const readCard = (state, now = Date.now()) =>
  ({ ...state, cards: { ...state.cards, [state.current.concept]: state.cards[state.current.concept] ?? now } });

export function validItem(content, item) {
  if (!item) return false;
  if (item.kind === "card") return !!content.conceptById[item.concept];
  const q = content.questionById[item.id];
  return q?.status === "verified" && Array.isArray(item.order) && item.order.length === (q.pairs ?? q.choices).length;
}

// ---------- test-out ----------
// Hardest hand-written kinds first, a fixed number per concept, mixed together.
export function startTest(content, state, unit, now = Date.now(), rng = Math.random, cfg = CONFIG) {
  const picks = content.unitById[unit].concepts.map((c) => {
    const families = new Set();
    return shuffle(content.live[c.id], rng).sort((a, b) => b.difficulty - a.difficulty)
      .filter((q) => !families.has(q.family) && families.add(q.family)).slice(0, cfg.testOut.perConcept);
  });
  const items = Array.from({ length: cfg.testOut.perConcept }, (_, i) => shuffle(picks.map((p) => p[i]).filter(Boolean), rng))
    .flat().map((q) => present(q, rng));
  return { ...state, test: { unit, at: now, pos: 0, wrong: 0, items } };
}

export const allowedMisses = (test, cfg = CONFIG) => test.items.length - Math.ceil(test.items.length * cfg.testOut.accuracy);
export const testResult = (test, cfg = CONFIG) =>
  test.wrong > allowedMisses(test, cfg) ? "failed" : test.pos >= test.items.length ? "passed" : null;
// Answers are shown as you go, so a failed test can be retried the next day.
export const canTest = (state, unit, now = Date.now()) =>
  !state.testTried[unit] || dayKey(state.testTried[unit]) !== dayKey(now);

export function answerTest(state, result, now = Date.now(), cfg = CONFIG) {
  const { test } = state;
  const item = test.items[test.pos];
  if (!item || item.answered) return state;
  const next = { ...test, wrong: test.wrong + (result.ok ? 0 : 1),
    items: test.items.map((i) => (i === item ? { ...i, answered: result } : i)) };
  const out = { ...state, test: next, log: [...state.log, { q: item.id, c: item.concept, ok: result.ok, a: result.a, t: now }] };
  // Leaving after a fatal miss must not allow another try today.
  if (testResult(next, cfg) === "failed") out.testTried = { ...state.testTried, [test.unit]: now };
  return out;
}

export function advanceTest(state, now = Date.now(), cfg = CONFIG) {
  const test = { ...state.test, pos: state.test.pos + 1 };
  if (testResult(test, cfg) !== "passed") return { ...state, test };
  const cards = { ...state.cards };
  for (const i of test.items) cards[i.concept] ??= now;
  return { ...state, test, cards, testedOut: { ...state.testedOut, [test.unit]: now } };
}
