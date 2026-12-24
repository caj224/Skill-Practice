import { describe, expect, it } from "vitest";
import { buildContent } from "../src/engine/content.js";
import { emptyState, isOpen, isPassed, mergeStates, readState } from "../src/engine/progress.js";
import { advance, answer, buildSession, canResume, interleave } from "../src/engine/session.js";
import { loadRaw } from "../scripts/load-content.mjs";

const rng = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const concept = (id, prerequisites = []) => ({ id, title: id, prerequisites });
const question = (c, n) => ({ id: `${c}-${n}`, concept: c, type: "choice", difficulty: 1, answer: 0,
  choices: [{ text: "x" }, { text: "y" }, { text: "z" }] });
const qs = (c) => [1, 2, 3, 4, 5].map((n) => question(c, n));
const units = [
  { id: "u1", track: "t1", concepts: [concept("a"), concept("b", ["a"])], questions: [...qs("a"), ...qs("b")] },
  { id: "u2", track: "t2", concepts: [concept("x"), concept("y", ["x"])], questions: [...qs("x"), ...qs("y")] },
];
const reviews = Object.fromEntries(units.flatMap((u) => u.questions.map((q) => [q.id, { status: "verified" }])));
const content = buildContent({ tracks: [{ id: "t1", units: ["u1"] }, { id: "t2", units: ["u2"] }], units, terms: [], sources: {}, reviews });
const log = (c, results, t0 = 1) => results.map((ok, i) => ({ q: `${c}-${(i % 5) + 1}`, c, ok, a: 0, t: t0 + i }));
const ofKind = (s, kind) => s.items.filter((i) => i.kind === kind);

describe("passing and opening concepts", () => {
  it("needs 3 of the last 4 correct", () => {
    expect(isPassed(log("a", [true, true]), "a")).toBe(false);
    expect(isPassed(log("a", [true, true, true]), "a")).toBe(true);
    expect(isPassed(log("a", [true, true, true, false]), "a")).toBe(true);
    expect(isPassed(log("a", [true, true, true, false, false]), "a")).toBe(false);
  });
  it("keeps a concept closed until its prerequisite is passed", () => {
    expect(isOpen(content.conceptById.b, [])).toBe(false);
    expect(isOpen(content.conceptById.b, log("a", [true, true, true]))).toBe(true);
  });
});

describe("building a session", () => {
  it("starts with one concept per track, card before questions, mixed together", () => {
    const s = buildSession(content, emptyState(), 1, rng());
    expect(ofKind(s, "card").map((i) => i.concept).sort()).toEqual(["a", "x"]);
    expect(ofKind(s, "question")).toHaveLength(10);
    for (const c of ["a", "x"]) {
      const first = s.items.findIndex((i) => i.concept === c);
      expect(s.items[first].kind).toBe("card");
    }
    const order = ofKind(s, "question").map((i) => i.concept);
    expect(order.every((c, i) => i === 0 || c !== order[i - 1])).toBe(true);
  });
  it("is about 70% review once concepts have been seen", () => {
    const state = { ...emptyState(), cards: { a: 1, x: 1 }, log: [...log("a", [true, true, true]), ...log("x", [true, true, true])] };
    const s = buildSession(content, state, 99, rng());
    const fresh = ofKind(s, "card").map((i) => i.concept);
    expect(fresh).toHaveLength(1);
    const q = ofKind(s, "question");
    expect(q).toHaveLength(12);
    expect(q.filter((i) => i.concept === fresh[0])).toHaveLength(4);
  });
  it("introduces nothing new while prerequisites are not passed", () => {
    const state = { ...emptyState(), cards: { a: 1, x: 1 }, log: [...log("a", [false]), ...log("x", [false])] };
    const s = buildSession(content, state, 99, rng());
    expect(ofKind(s, "card")).toHaveLength(0);
    expect(ofKind(s, "question").length).toBeGreaterThan(0);
  });
  it("never shows unreviewed questions or repeats one", () => {
    const partial = buildContent({ tracks: content.tracks, units, terms: [], sources: {}, reviews: { ...reviews, "a-1": { status: "flagged" } } });
    const ids = ofKind(buildSession(partial, emptyState(), 1, rng()), "question").map((i) => i.id);
    expect(ids).not.toContain("a-1");
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("interleaves uneven groups without losing any", () => {
    const g = (c, n) => Array(n).fill({ concept: c });
    expect(interleave([g("a", 4), g("b", 1)])).toHaveLength(5);
  });
});

describe("answering", () => {
  const begin = () => {
    const state = { ...emptyState() };
    state.session = buildSession(content, state, 1, rng());
    return advance(state, 2); // past the first card
  };
  it("saves the answer at once and ignores a second tap", () => {
    const one = answer(content, begin(), { ok: true, a: 0 }, 3, rng());
    expect(one.log).toHaveLength(1);
    expect(answer(content, one, { ok: false, a: 1 }, 4, rng())).toBe(one);
  });
  it("brings a missed concept back 3 items later, only once", () => {
    const state = begin();
    const missed = state.session.items[state.session.pos];
    let next = answer(content, state, { ok: false, a: 1 }, 3, rng());
    const back = next.session.items[state.session.pos + 3];
    expect(back).toMatchObject({ concept: missed.concept, retry: true });
    const length = next.session.items.length;
    next = { ...next, session: { ...next.session, pos: state.session.pos + 3, answered: null } };
    expect(answer(content, next, { ok: false, a: 1 }, 5, rng()).session.items).toHaveLength(length);
  });
  it("resumes an unfinished session but not a finished or outdated one", () => {
    const { session } = begin();
    expect(canResume(content, session)).toBe(true);
    expect(canResume(content, { ...session, pos: session.items.length })).toBe(false);
    expect(canResume(content, { ...session, items: [{ kind: "question", id: "gone", order: [] }] })).toBe(false);
  });
});

describe("saved data", () => {
  it("merges two copies without losing or doubling answers", () => {
    const a = { ...emptyState(), log: log("a", [true, true]), cards: { a: 5 } };
    const b = { ...emptyState(), log: [...log("a", [true, true]), ...log("x", [false], 50)], cards: { a: 3, x: 9 } };
    const m = mergeStates(a, b);
    expect(m.log).toHaveLength(3);
    expect(m.cards).toEqual({ a: 3, x: 9 });
  });
  it("rejects files that aren't backups", () => {
    expect(readState(null)).toBe(null);
    expect(readState({ classes: {} })).toBe(null);
    expect(readState({ log: [{ bad: 1 }] }).log).toEqual([]);
  });
});

describe("the real course", () => {
  it("can be finished by someone who always answers correctly", () => {
    const real = buildContent(loadRaw());
    let state = emptyState();
    for (let day = 1; day <= 40; day++) {
      state = { ...state, session: buildSession(real, state, day, rng()) };
      while (state.session.pos < state.session.items.length) {
        const t = day * 1000 + state.session.pos;
        if (state.session.items[state.session.pos].kind === "question") state = answer(real, state, { ok: true, a: 0 }, t, rng());
        state = advance(state, t);
      }
    }
    expect(real.concepts.filter((c) => !isPassed(state.log, c.id)).map((c) => c.id)).toEqual([]);
  });
});
