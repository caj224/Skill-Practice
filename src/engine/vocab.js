import { CONFIG } from "../config.js";
import { shuffle } from "./practice.js";
import { daysLater } from "./progress.js";

// Vocabulary has its own answer log, state.vocab: [{ q: term id, d: direction, ok, a: chosen term id, t }].
// Nothing here is read by analyze(), so it never counts toward passing or mastering a concept.
// Each term is asked both ways, and each way has its own review schedule.
export const DIRECTIONS = ["meaning", "term"]; // term -> meaning, then meaning -> term

const homes = (t) => [t.concept, ...(t.also ?? [])];
export const seenTerms = (content, state) => content.terms.filter((t) => homes(t).some((c) => state.cards[c]));
export const tooClose = (a, b) => !!(a.near?.includes(b.id) || b.near?.includes(a.id));

const optionsFor = (terms, term) => terms.filter((t) => t.id !== term.id && !tooClose(t, term));
const usable = (content, state, cfg) => {
  const terms = seenTerms(content, state);
  return terms.length < cfg.vocab.minTerms ? [] : terms.filter((t) => optionsFor(terms, t).length >= 2);
};

// One record per term and direction: { step, due, ok, at } where at is its last place in the log.
function replay(log, cfg) {
  const map = {};
  const last = cfg.reviewDays.length - 1;
  log.forEach((e, at) => {
    const key = `${e.q}|${e.d}`;
    const r = map[key];
    if (!r) map[key] = { step: 0, due: daysLater(e.t, cfg.reviewDays[0]), ok: e.ok, at };
    else {
      if (!e.ok) { r.step = Math.max(0, r.step - cfg.missSteps); r.due = daysLater(e.t, cfg.reviewDays[r.step]); }
      else if (e.t >= r.due) { r.step = Math.min(last, r.step + 1); r.due = daysLater(e.t, cfg.reviewDays[r.step]); }
      Object.assign(r, { ok: e.ok, at });
    }
  });
  return map;
}

// known: the latest answer was right in both directions.
export function vocabStats(content, state, now = Date.now(), cfg = CONFIG) {
  const map = replay(state.vocab, cfg);
  const terms = usable(content, state, cfg);
  const rows = terms.map((t) => DIRECTIONS.map((d) => map[`${t.id}|${d}`]));
  return { total: terms.length,
    known: rows.filter((r) => r.every((x) => x?.ok)).length,
    due: rows.flat().filter((x) => x && x.due <= now).length };
}

// Endless, like the main practice: misses first, then due reviews mixed with new
// terms, then extra practice on whatever was seen longest ago.
export function nextVocab(content, state, now = Date.now(), rng = Math.random, cfg = CONFIG) {
  const { vocab: log } = state;
  const map = replay(log, cfg);
  const terms = usable(content, state, cfg);
  const lastTerm = log.at(-1)?.q;
  const rows = terms.filter((t) => t.id !== lastTerm)
    .flatMap((term) => DIRECTIONS.map((dir) => ({ term, dir, r: map[`${term.id}|${dir}`], first: map[`${term.id}|meaning`] })));
  if (!rows.length) return null;
  const rested = (r) => log.length - r.at > cfg.retryGap;
  const oldest = (list) => list.sort((a, b) => a.r.at - b.r.at)[0];

  const asked = rows.filter((x) => x.r);
  const missed = asked.filter((x) => !x.r.ok && rested(x.r));
  const due = asked.filter((x) => x.r.ok && x.r.due <= now);
  // The second direction waits until the first is right and no longer fresh.
  const fresh = rows.filter((x) => !x.r && (x.dir === "meaning" || (x.first?.ok && rested(x.first))));
  const pick = missed.length ? oldest(missed)
    : due.length && (!fresh.length || rng() >= cfg.mix.newShare) ? due.sort((a, b) => a.r.due - b.r.due)[0]
    : fresh.length ? fresh.find((x) => x.dir === "term") ?? fresh[0]
    : oldest(asked);

  // Wrong choices are terms already met, nearest topics first, so guessing is hard.
  const conceptOf = (t) => content.conceptById[t.concept];
  const distance = (t) => {
    const a = conceptOf(t), b = conceptOf(pick.term);
    return a.id === b.id ? 0 : a.unit === b.unit ? 1 : a.track === b.track ? 2 : 3;
  };
  const wrong = optionsFor(seenTerms(content, state), pick.term)
    .map((t) => ({ t, at: distance(t) + rng() * 1.5 })).sort((a, b) => a.at - b.at).slice(0, 3).map((x) => x.t.id);
  return { term: pick.term.id, dir: pick.dir, options: shuffle([pick.term.id, ...wrong], rng), answered: null,
    ...(pick.r && !pick.r.ok && { retry: true }) };
}

export function validVocab(content, item) {
  const has = (id) => content.terms.some((t) => t.id === id);
  return !!item && DIRECTIONS.includes(item.dir) && Array.isArray(item.options) && item.options.includes(item.term) && item.options.every(has);
}

// The same shape as a written question, so the same screen can show it.
export function vocabQuestion(content, state, item) {
  const find = (id) => content.terms.find((t) => t.id === id);
  const term = find(item.term);
  const card = content.conceptById[homes(term).find((c) => state.cards[c]) ?? term.concept].card;
  const toMeaning = item.dir === "meaning";
  return {
    id: `term:${term.id}`, type: toMeaning ? "meaning" : "term",
    stem: toMeaning ? term.term : term.definition,
    choices: item.options.map(find).map((t) => ({
      text: toMeaning ? t.definition : t.term,
      why: t === term ? `From the card: ${card.example}` : toMeaning ? `That describes "${t.term}".` : t.definition,
    })),
    answer: item.options.indexOf(term.id),
    intuition: `${term.term}: ${term.definition}`,
  };
}

export function answerVocab(state, result, now = Date.now()) {
  const item = state.vocabItem;
  if (!item || item.answered) return state;
  const entry = { q: item.term, d: item.dir, ok: result.ok, a: item.options[result.a], t: now };
  return { ...state, vocab: [...state.vocab, entry], vocabItem: { ...item, answered: result } };
}
