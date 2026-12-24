import { CONFIG } from "../config.js";
import { liveQuestions } from "./content.js";
import { attempts, isOpen, isPassed } from "./progress.js";

export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const lastTime = (log, test) => log.reduce((t, e) => (test(e) ? Math.max(t, e.t) : t), 0);

// Unseen questions first, then the one answered longest ago; easier ones break ties.
export function pickQuestion(content, log, conceptId, used) {
  return liveQuestions(content, conceptId)
    .filter((q) => !used.has(q.id))
    .map((q) => ({ q, last: lastTime(log, (e) => e.q === q.id) }))
    .sort((a, b) => a.last - b.last || a.q.difficulty - b.q.difficulty)[0]?.q ?? null;
}

// Presentation order is stored with the item so a resumed session looks the same.
function questionItem(q, rng, retry = false) {
  const n = q.type === "match" ? q.pairs.length : q.choices.length;
  const order = [...Array(n).keys()];
  return { kind: "question", id: q.id, concept: q.concept, retry,
    order: q.type === "true-false" ? order : shuffle(order, rng) };
}

// Spread each concept's questions out so neighbours differ whenever possible.
export function interleave(groups) {
  const left = groups.map((g) => [...g]).filter((g) => g.length);
  const out = [];
  while (left.some((g) => g.length)) {
    const prev = out.at(-1)?.concept;
    const options = left.filter((g) => g.length);
    const pool = options.filter((g) => g[0].concept !== prev);
    const next = (pool.length ? pool : options).reduce((a, b) => (b.length > a.length ? b : a));
    out.push(next.shift());
  }
  return out;
}

export function buildSession(content, state, now = Date.now(), rng = Math.random, cfg = CONFIG.session) {
  const { log, cards } = state;
  const usable = content.concepts.filter((c) => liveQuestions(content, c.id).length);
  const seen = usable.filter((c) => cards[c.id]);
  const seenInTrack = (t) => seen.filter((c) => c.track === t).length;
  // Next unread concept in each track, least-started track first.
  const fresh = content.tracks
    .map((t) => usable.find((c) => c.track === t.id && !cards[c.id] && isOpen(c, log)))
    .filter(Boolean)
    .sort((a, b) => seenInTrack(a.track) - seenInTrack(b.track));

  const used = new Set();
  const plan = new Map(); // concept id -> questions
  const add = (id) => {
    const q = pickQuestion(content, log, id, used);
    if (!q) return false;
    used.add(q.id);
    plan.set(id, [...(plan.get(id) ?? []), q]);
    return true;
  };

  const intro = seen.length ? fresh.slice(0, 1) : fresh.slice(0, cfg.firstConcepts);
  const perIntro = seen.length ? Math.round(cfg.size * cfg.newShare) : cfg.firstQuestions;
  for (const c of intro) for (let i = 0; i < perIntro; i++) add(c.id);

  if (seen.length) {
    const byAge = [...seen].sort((a, b) =>
      lastTime(log, (e) => e.c === a.id) - lastTime(log, (e) => e.c === b.id));
    const shaky = byAge.filter((c) => !isPassed(log, c.id));
    const solid = byAge.filter((c) => isPassed(log, c.id));
    // Shaky concepts get two turns for every one a solid concept gets.
    const cycle = [...shaky, ...solid, ...shaky];
    let progress = true;
    while (used.size < cfg.size && progress) {
      progress = false;
      for (const c of cycle) {
        if (used.size >= cfg.size) break;
        if (add(c.id)) progress = true;
      }
    }
  }

  const introIds = new Set(intro.map((c) => c.id));
  const items = [];
  for (const item of interleave([...plan.values()].map((qs) => qs.map((q) => questionItem(q, rng))))) {
    if (introIds.delete(item.concept)) items.push({ kind: "card", concept: item.concept });
    items.push(item);
  }
  return { startedAt: now, items, pos: 0, answered: null };
}

// Record an answer. Everything is saved immediately, so quitting loses nothing.
export function answer(content, state, result, now = Date.now(), rng = Math.random, cfg = CONFIG.session) {
  const s = state.session;
  const item = s.items[s.pos];
  if (item?.kind !== "question" || s.answered) return state;
  const log = [...state.log, { q: item.id, c: item.concept, ok: result.ok, a: result.a, t: now }];
  let items = s.items;
  if (!result.ok && !item.retry) {
    const used = new Set(items.filter((i) => i.kind === "question").map((i) => i.id));
    const again = pickQuestion(content, log, item.concept, used) ?? content.questionById[item.id];
    const at = Math.min(items.length, s.pos + cfg.retryGap);
    items = [...items.slice(0, at), questionItem(again, rng, true), ...items.slice(at)];
  }
  return { ...state, log, session: { ...s, items, answered: result } };
}

export function advance(state, now = Date.now()) {
  const s = state.session;
  const item = s.items[s.pos];
  const cards = item?.kind === "card" && !state.cards[item.concept]
    ? { ...state.cards, [item.concept]: now } : state.cards;
  return { ...state, cards, session: { ...s, pos: s.pos + 1, answered: null } };
}

// A saved session is only reusable if it is unfinished and its content still exists.
export function canResume(content, session) {
  return !!session && session.pos < session.items.length && session.items.every((i) => {
    if (i.kind === "card") return !!content.conceptById[i.concept];
    const q = content.questionById[i.id];
    return q?.status === "verified" && i.order?.length === (q.pairs ?? q.choices).length;
  });
}
