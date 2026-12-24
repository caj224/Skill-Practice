import { describe, expect, it } from "vitest";
import { loadRaw } from "../scripts/load-content.mjs";
import { buildContent } from "../src/engine/content.js";
import { analyze, emptyState, mergeStates, readState } from "../src/engine/progress.js";
import { answerVocab, nextVocab, seenTerms, tooClose, validVocab, vocabQuestion, vocabStats } from "../src/engine/vocab.js";

const content = buildContent(loadRaw());
const find = (id) => content.terms.find((t) => t.id === id);
const makeRng = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const day = (n, hour = 12) => new Date(2026, 0, n, hour).getTime();
const read = (...ids) => ({ ...emptyState(), cards: Object.fromEntries(ids.map((id) => [id, 1])) });
const everything = read(...content.concepts.map((c) => c.id));

// Answers n terms in one sitting, a second apart. right(item) decides each answer.
function play(state, n, t0, right = () => true, rng = makeRng()) {
  const items = [];
  for (let i = 0; i < n; i++) {
    const t = t0 + i * 1000;
    const item = nextVocab(content, state, t, rng);
    items.push(item);
    const a = item.options.findIndex((o) => (o === item.term) === !!right(item));
    state = answerVocab({ ...state, vocabItem: item }, { ok: item.options[a] === item.term, a }, t);
  }
  return { state, items };
}

describe("vocabulary", () => {
  it("stays closed until a few terms have been met", () => {
    expect(nextVocab(content, emptyState())).toBe(null);
    expect(nextVocab(content, read("l-vector"))).toBe(null);
    expect(nextVocab(content, read("p-probability"))).not.toBe(null);
  });

  it("only ever shows terms from cards already read, wrong choices included", () => {
    const state = read("p-probability", "s-return", "t-ci");
    const met = new Set(seenTerms(content, state).map((t) => t.id));
    expect(met.has("normal")).toBe(true); // t-ci's card also defines it
    for (const i of play(state, 80, day(1)).items) for (const o of i.options) expect(met.has(o)).toBe(true);
  });

  it("asks every term both ways, meaning first, and never the same term twice running", () => {
    const { state, items } = play(everything, content.terms.length * 2, day(1));
    expect(new Set(items.map((i) => `${i.term}|${i.dir}`)).size).toBe(content.terms.length * 2);
    const first = {};
    items.forEach((i, n) => { first[i.term] ??= i.dir; if (n) expect(i.term).not.toBe(items[n - 1].term); });
    expect(Object.values(first).every((d) => d === "meaning")).toBe(true);
    expect(vocabStats(content, state, day(1)).known).toBe(content.terms.length);
  });

  it("never offers two terms that mean almost the same", () => {
    for (const i of play(everything, 400, day(1)).items) {
      expect(new Set(i.options).size).toBe(4);
      for (const o of i.options) if (o !== i.term) expect(tooClose(find(o), find(i.term))).toBe(false);
    }
  });

  it("brings a miss back soon, but not straight away", () => {
    let n = 0;
    const { items } = play(everything, 12, day(1), () => n++ !== 0);
    const again = items.findIndex((i, k) => k > 0 && i.term === items[0].term && i.dir === items[0].dir);
    expect(again).toBeGreaterThan(3);
    expect(again).toBeLessThan(7);
    expect(items[again].retry).toBe(true);
  });

  it("spaces reviews out: 1 day, then 3, and a miss steps back", () => {
    const state = read("p-probability");
    const log = (...entries) => ({ ...state, vocab: entries.map(([d, ok]) => ({ q: "event", d: "meaning", ok, a: "event", t: day(d) })) });
    const due = (s, d) => vocabStats(content, s, day(d)).due;
    expect(due(log([1, true]), 1)).toBe(0);
    expect(due(log([1, true]), 2)).toBe(1);
    expect(due(log([1, true], [2, true]), 4)).toBe(0);
    expect(due(log([1, true], [2, true]), 5)).toBe(1);
    expect(due(log([1, true], [2, true], [5, false]), 6)).toBe(1);
  });

  it("never runs out, even with few terms and nothing due", () => {
    expect(play(read("p-probability"), 60, day(1)).items.every(Boolean)).toBe(true);
    let n = 0;
    expect(play(read("s-return", "s-benchmark"), 60, day(1), () => n++ % 3).items.every(Boolean)).toBe(true);
  });

  it("does not touch concept progress", () => {
    const { state } = play(everything, 200, day(1));
    expect(state.log).toEqual([]);
    expect(analyze(content, state)).toEqual(analyze(content, everything));
  });

  it("survives a reload, a merge and an older backup", () => {
    const { state } = play(everything, 5, day(1));
    const back = readState(JSON.parse(JSON.stringify(state)));
    expect(back.vocab).toEqual(state.vocab);
    expect(validVocab(content, back.vocabItem)).toBe(true);
    expect(mergeStates(back, state).vocab).toHaveLength(5);
    expect(readState({ v: 2, cards: {}, log: [] }).vocab).toEqual([]);
    expect(validVocab(content, { term: "gone", dir: "meaning", options: ["gone"] })).toBe(false);
  });

  it("explains both the right choice and the wrong ones", () => {
    for (const i of play(everything, 232, day(1)).items) {
      const q = vocabQuestion(content, everything, i);
      expect(q.choices[q.answer].text).toBe(i.dir === "meaning" ? find(i.term).definition : find(i.term).term);
      expect(q.choices.every((c) => c.text && c.why)).toBe(true);
    }
  });
});
