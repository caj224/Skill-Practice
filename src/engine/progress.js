import { CONFIG } from "../config.js";

// state = { cards: { conceptId: time first read }, log: [{ q, c, ok, a, t }], reports, session }
export const emptyState = () => ({ v: 1, cards: {}, log: [], reports: [], session: null });

export const attempts = (log, conceptId) => log.filter((e) => e.c === conceptId);

export function isPassed(log, conceptId, cfg = CONFIG.pass) {
  const recent = attempts(log, conceptId).slice(-cfg.window);
  return recent.filter((e) => e.ok).length >= cfg.correct;
}

export const isOpen = (concept, log) => concept.prerequisites.every((id) => isPassed(log, id));

// Combine two saved copies without losing answers from either.
export function mergeStates(a, b) {
  const union = (x, y) => {
    const seen = new Map();
    for (const e of [...x, ...y]) seen.set(`${e.q}|${e.t}`, e);
    return [...seen.values()].sort((m, n) => m.t - n.t);
  };
  const cards = { ...a.cards };
  for (const [id, t] of Object.entries(b.cards)) cards[id] = Math.min(t, cards[id] ?? t);
  return { ...a, cards, log: union(a.log, b.log), reports: union(a.reports, b.reports) };
}

// Accepts parsed JSON from storage or a backup. Returns null if it isn't ours.
export function readState(data) {
  if (!data || typeof data !== "object" || !Array.isArray(data.log)) return null;
  const okEntry = (e) => e && typeof e.q === "string" && Number.isFinite(e.t);
  return {
    ...emptyState(),
    cards: data.cards && typeof data.cards === "object" ? data.cards : {},
    log: data.log.filter((e) => okEntry(e) && typeof e.c === "string" && typeof e.ok === "boolean"),
    reports: Array.isArray(data.reports) ? data.reports.filter(okEntry) : [],
    session: data.session && Array.isArray(data.session.items) ? data.session : null,
  };
}
