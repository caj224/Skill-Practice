import { CONFIG } from "../config.js";
import { present, validItem } from "./practice.js";

// A case is one backtest told in steps. Every step is a question with new evidence before it,
// and the last one is a verdict: keep, fix or kill.
// state.cases: { caseId: { pos, items, done: { right, total, t } | null } }
// Answers go in the main log, so they count toward the concepts they test.
export const caseOpen = (state, c) => c.uses.every((id) => state.cards[id]);

// The saved run, or null if it was never started or its questions have changed since.
export function caseRun(content, state, c) {
  const run = state.cases[c.id];
  const fits = run?.items?.length === c.steps.length && Number.isInteger(run.pos) &&
    run.items.every((i, n) => i?.id === c.steps[n].id && validItem(content, i));
  return fits ? run : null;
}
export const caseOver = (run) => run.pos >= run.items.length;

export function startCase(state, c, rng = Math.random) {
  const run = { pos: 0, items: c.steps.map((s) => present(s, rng)), done: state.cases[c.id]?.done ?? null };
  return { ...state, cases: { ...state.cases, [c.id]: run } };
}

export function answerCase(state, id, result, now = Date.now(), cfg = CONFIG) {
  const run = state.cases[id];
  const item = run?.items[run.pos];
  if (!item || item.answered) return state;
  const log = [...state.log, { q: item.id, c: item.concept, ok: result.ok, a: result.a, t: now }];
  // A miss brings the concept back in normal practice.
  const retries = result.ok || state.retries.some((r) => r.c === item.concept) ? state.retries
    : [...state.retries, { c: item.concept, at: log.length + cfg.retryGap }];
  const items = run.items.map((i) => (i === item ? { ...i, answered: result } : i));
  return { ...state, log, retries, cases: { ...state.cases, [id]: { ...run, items } } };
}

export function advanceCase(state, id, now = Date.now()) {
  const run = state.cases[id];
  if (!run?.items[run.pos]?.answered) return state;
  const next = { ...run, pos: run.pos + 1 };
  if (caseOver(next)) next.done = { right: next.items.filter((i) => i.answered.ok).length, total: next.items.length, t: now };
  return { ...state, cases: { ...state.cases, [id]: next } };
}
