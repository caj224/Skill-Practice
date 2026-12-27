import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config.js";
import { buildContent } from "../src/engine/content.js";
import { advanceTest, allowedMisses, answer, answerTest, canTest, nextItem, pickQuestion, readCard, setEasy, startTest, targetLevel, testResult, validItem } from "../src/engine/practice.js";
import { analyze, conceptOpen, emptyState, mergeStates, readState, unitMastered, unitOpen } from "../src/engine/progress.js";
import { loadRaw } from "../scripts/load-content.mjs";

const makeRng = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const day = (n, hour = 12) => new Date(2026, 0, n, hour).getTime();
const concept = (id, prerequisites = []) => ({ id, title: id, prerequisites });
const qs = (c) => [1, 2, 3, 4, 5].map((n) => ({ id: `${c}-${n}`, concept: c, type: "choice", difficulty: 1, answer: 0,
  choices: [{ text: "x" }, { text: "y" }, { text: "z" }] }));
const units = [
  { id: "u1", track: "t1", concepts: [concept("a"), concept("b", ["a"])], questions: [...qs("a"), ...qs("b")] },
  { id: "u2", track: "t2", concepts: [concept("x"), concept("y", ["x"])], questions: [...qs("x"), ...qs("y")] },
  { id: "u3", track: "t1", requires: ["u1"], concepts: [concept("z")], questions: qs("z") },
];
const reviews = Object.fromEntries(units.flatMap((u) => u.questions.map((q) => [q.id, { status: "verified" }])));
const tracks = [{ id: "t1", units: ["u1", "u3"] }, { id: "t2", units: ["u2"] }];
const content = buildContent({ tracks, units, terms: [], sources: {}, reviews });
const log = (c, results, t = day(1)) => results.map((ok, i) => ({ q: `${c}-${(i % 5) + 1}`, c, ok, a: 0, t: t + i }));
const T = true, F = false;
const withLog = (entries, more = {}) => ({ ...emptyState(), log: [...entries].sort((p, q) => p.t - q.t),
  cards: Object.fromEntries(entries.map((e) => [e.c, 1])), ...more });
const stat = (state, c) => analyze(content, state)[c];
const mastery = (c) => [1, 2, 3].flatMap((d) => log(c, [T, T, T, T], day(d)));

// Plays n answers in one sitting. right(item) decides each answer.
function play(source, state, n, t0, { scope = "all", right = () => true } = {}) {
  const rng = makeRng();
  const items = [];
  let s = state, t = t0;
  for (let answered = 0; answered < n;) {
    s = { ...s, current: nextItem(source, s, scope, ++t, rng) };
    if (!s.current) break;
    items.push(s.current);
    if (s.current.kind === "card") { s = readCard(s, t); continue; }
    const ok = right(s.current);
    s = answer(source, s, { ok, a: ok ? 0 : 1 }, t);
    answered++;
  }
  return { state: s, items };
}

describe("passing, mastery and locks", () => {
  it("passes on 3 of the last 4 correct", () => {
    expect(stat(withLog(log("a", [T, T])), "a").passed).toBe(false);
    expect(stat(withLog(log("a", [T, T, F, T])), "a").passed).toBe(true);
    expect(stat(withLog(log("a", [T, T, T, F, F])), "a").passed).toBe(false);
  });
  it("masters only with enough answers, accuracy and days", () => {
    expect(stat(withLog(mastery("a")), "a").mastered).toBe(true);
    expect(stat(withLog(log("a", Array(12).fill(T))), "a").mastered).toBe(false); // one day
    expect(stat(withLog([1, 2, 3].flatMap((d) => log("a", [T, T, T], day(d)))), "a").mastered).toBe(false); // 9 answers
    expect(stat(withLog([1, 2, 3].flatMap((d) => log("a", [T, T, T, F], day(d)))), "a").mastered).toBe(false); // 75%
  });
  it("opens a concept once its prerequisite is passed, and never closes it again", () => {
    const open = (s, c) => conceptOpen(content, analyze(content, s), content.conceptById[c]);
    expect(open(emptyState(), "b")).toBe(false);
    expect(open(withLog(log("a", [T, T, T])), "b")).toBe(true);
    expect(open(withLog(log("a", [T, T, T, F, F, F])), "b")).toBe(true);
  });
  it("opens a unit once every concept it requires has been passed, without mastery", () => {
    const open = (s) => unitOpen(content, analyze(content, s), "u3");
    const both = [...log("a", [T, T, T]), ...log("b", [T, T, T])];
    expect(open(withLog(mastery("a")))).toBe(false);
    expect(open(withLog([...log("a", [T, T, T]), ...log("b", [T, T])]))).toBe(false);
    expect(open(withLog(both))).toBe(true);
    expect(unitMastered(content, analyze(content, withLog(both)), "u1")).toBe(false);
    expect(open(withLog([...both, ...log("a", [F, F, F], day(9))]))).toBe(true);
  });
  it("keeps a unit open once a card in it has been read, even if it now requires more", () => {
    const stats = analyze(content, { ...emptyState(), cards: { z: 1 } });
    expect(unitOpen(content, stats, "u3")).toBe(true);
    expect(unitOpen(content, analyze(content, emptyState()), "u3")).toBe(false);
  });
});

describe("spaced repetition", () => {
  const dueDay = (entries) => new Date(stat(withLog(entries), "a").due).getDate();
  const passed = log("a", [T, T, T]);
  it("comes back after 1, 3, then 7 days when answered on time", () => {
    expect(dueDay(passed)).toBe(2);
    expect(dueDay([...passed, ...log("a", [T], day(2))])).toBe(5);
    expect(dueDay([...passed, ...log("a", [T], day(2)), ...log("a", [T], day(5))])).toBe(12);
  });
  it("is due from the start of the day, whatever time you practiced", () => {
    expect(stat(withLog(log("a", [T, T, T], day(1, 23))), "a").due).toBe(new Date(2026, 0, 2).getTime());
  });
  it("ignores correct extra practice before the due date", () =>
    expect(dueDay([...passed, ...log("a", [T, T, T, T], day(1, 15))])).toBe(2));
  it("comes back sooner after a miss", () => {
    const steps = [...passed, ...log("a", [T], day(2)), ...log("a", [T], day(5)), ...log("a", [T], day(12))];
    expect(dueDay(steps)).toBe(26);
    expect(dueDay([...steps, ...log("a", [F], day(26))])).toBe(29);
  });
});

describe("endless practice", () => {
  it("opens with a card, quizzes it, then brings in the other track", () => {
    const { items } = play(content, emptyState(), 2, day(1));
    expect(items.map((i) => `${i.kind} ${i.concept}`)).toEqual(["card a", "question a", "card x", "question x"]);
  });
  it("never runs out, and never shows a locked or unreviewed question", () => {
    const partial = buildContent({ tracks, units, terms: [], sources: {}, reviews: { ...reviews, "a-1": { status: "flagged" } } });
    // b is never answered right, so its unit is never passed and u3 (concept z) must stay locked.
    const { state, items } = play(partial, emptyState(), 300, day(1), { right: (i) => i.concept !== "b" });
    expect(state.log).toHaveLength(300);
    expect(items.some((i) => i.id === "a-1" || i.concept === "z")).toBe(false);
  });
  const solid = ["a", "b", "x"].flatMap((c) => log(c, [T, T, T], day(1)));
  it("keeps new material to 30% of recent answers while reviews are due", () => {
    // b and x are due; y is still being learned; `fresh` of today's 10 answers were new.
    // u3 is left out, because its new card would be served ahead of y.
    const two = buildContent({ tracks: [{ id: "t1", units: ["u1"] }, tracks[1]], units: units.slice(0, 2), terms: [], sources: {}, reviews });
    const next = (fresh) => {
      const today = [...log("y", Array(9).fill(F), day(2)).map((e, i) => ({ ...e, n: i < fresh })), ...log("a", [T], day(2, 13))];
      return nextItem(two, withLog([...solid, ...today]), "all", day(2, 14), makeRng());
    };
    expect(next(2)).toMatchObject({ concept: "y", n: true });
    expect(["b", "x"]).toContain(next(3).concept);
  });
  it("holds back new concepts when reviews pile up", () => {
    const cfg = { mix: { newShare: 0.3, idleNewShare: 0.6, window: 10, learning: 2, backlog: 2 }, retryGap: 3, relapse: { misses: 2, window: 3 } };
    const full = { ...CONFIG, ...cfg };
    expect(nextItem(content, withLog(solid), "all", day(2), makeRng(), full).kind).toBe("question");
    expect(nextItem(content, withLog(solid), "all", day(2), makeRng()).kind).toBe("card");
  });
  it("avoids asking the same concept twice in a row", () => {
    const { items } = play(content, withLog(solid), 60, day(1, 13));
    const asked = items.filter((i) => i.kind === "question").map((i) => i.concept);
    expect(asked.filter((c, i) => i && c === asked[i - 1])).toHaveLength(0);
  });
  it("stays inside a chosen unit", () => {
    const { items } = play(content, emptyState(), 40, day(1), { scope: "u2" });
    expect(new Set(items.map((i) => i.concept))).toEqual(new Set(["x", "y"]));
    expect(nextItem(content, emptyState(), "u3", day(1))).toBe(null);
  });
  it("brings a missed concept back soon with a different question", () => {
    let missed = null;
    const { state, items } = play(content, withLog(solid), 5, day(1, 13), { right: (i) => { if (missed) return true; missed = i; return false; } });
    const back = items.filter((i) => i.kind === "question")[4]; // the miss, three others, then this
    expect(back).toMatchObject({ concept: missed.concept, retry: true });
    expect(back.id).not.toBe(missed.id);
    expect(state.retries).toEqual([]);
  });
  it("goes back to the prerequisite after repeated misses", () => {
    const s = { ...withLog([...log("a", [T, T, T]), ...log("b", [F], day(1, 13))]), current: { kind: "question", id: "b-2", concept: "b", order: [0, 1, 2] } };
    expect(answer(content, s, { ok: false, a: 1 }, day(1, 14)).retries.map((r) => r.c)).toContain("a");
  });
  it("saves at once and ignores a second tap", () => {
    const { state } = play(content, emptyState(), 1, day(1));
    expect(state.log).toHaveLength(1);
    expect(answer(content, state, { ok: false, a: 1 })).toBe(state);
  });
  it("prefers a kind of question you haven't seen lately", () => {
    const some = qs("a").map((q, i) => ({ ...q, family: i < 3 ? "same" : q.id }));
    const c = buildContent({ tracks, units: [{ ...units[0], questions: [...some, ...qs("b")] }], terms: [], sources: {}, reviews });
    expect(pickQuestion(c, [{ q: "a-1", c: "a", ok: true, t: 5 }], "a").family).not.toBe("same");
  });
  it("rejects a saved question that no longer exists", () => {
    expect(validItem(content, { kind: "question", id: "a-1", order: [0, 1, 2] })).toBe(true);
    expect(validItem(content, { kind: "question", id: "gone", order: [] })).toBe(false);
  });
});

describe("test-out", () => {
  const run = (misses) => {
    let s = startTest(content, emptyState(), "u1", day(1), makeRng());
    for (let i = 0; i < 4 && !testResult(s.test); i++) {
      s = answerTest(s, { ok: i >= misses, a: 0 }, day(1) + i);
      if (testResult(s.test) !== "failed") s = advanceTest(s, day(1) + i);
    }
    return s;
  };
  it("asks a fixed number per concept", () => {
    const { test } = startTest(content, emptyState(), "u1", day(1), makeRng());
    expect(test.items.map((i) => i.concept).sort()).toEqual(["a", "a", "b", "b"]);
    expect(allowedMisses(test)).toBe(0);
  });
  it("masters the unit, opens the next one, and still schedules reviews", () => {
    const s = run(0);
    const stats = analyze(content, s);
    expect(testResult(s.test)).toBe("passed");
    expect(stats.a.mastered && stats.b.mastered).toBe(true);
    expect(unitOpen(content, stats, "u3")).toBe(true);
    expect(new Date(stats.a.due).getDate()).toBe(4);
  });
  it("stops when it can't be passed and waits until tomorrow", () => {
    const s = run(1);
    expect(testResult(s.test)).toBe("failed");
    expect(canTest(s, "u1", day(1, 20))).toBe(false);
    expect(canTest(s, "u1", day(2, 1))).toBe(true);
  });
});

describe("saved data", () => {
  it("keeps progress from the first version of the app", () => {
    const old = { v: 1, cards: { a: 1 }, log: log("a", [T, T, T]), reports: [], session: { items: [], pos: 0 } };
    const s = readState(old);
    expect(s.log).toHaveLength(3);
    expect(stat(s, "a").passed).toBe(true);
    expect("session" in s).toBe(false);
  });
  it("merges two copies without losing or doubling answers", () => {
    const m = mergeStates(withLog(log("a", [T, T]), { cards: { a: 5 } }), withLog([...log("a", [T, T]), ...log("x", [F], day(2))], { cards: { a: 3, x: 9 }, testedOut: { u2: 7 } }));
    expect(m.log).toHaveLength(3);
    expect(m.cards).toEqual({ a: 3, x: 9 });
    expect(m.testedOut).toEqual({ u2: 7 });
  });
  it("rejects files that aren't backups", () => {
    expect(readState(null)).toBe(null);
    expect(readState({ classes: {} })).toBe(null);
    expect(readState({ log: [{ bad: 1 }] }).log).toEqual([]);
  });
});

describe("the real course", () => {
  it("can be mastered, locked units included, with 25 right answers a day", () => {
    const real = buildContent(loadRaw());
    let s = emptyState();
    for (let d = 1; d <= real.concepts.length; d++) s = play(real, s, 25, day(d)).state;
    const stats = analyze(real, s);
    expect(real.concepts.filter((c) => !stats[c.id].mastered).map((c) => c.id)).toEqual([]);
  });
});

describe("difficulty", () => {
  const entry = (q, ok, t) => ({ q, c: "a", ok, t });
  const graded = [1, 1, 1, 2, 2, 3, 3, 3].map((difficulty, i) => ({ ...qs("a")[0], id: "a-" + (i + 1), difficulty }));
  const c = buildContent({ tracks: [{ id: "t1", units: ["u1"] }], units: [{ id: "u1", track: "t1", concepts: [concept("a")], questions: graded }],
    terms: [], sources: {}, reviews: Object.fromEntries(graded.map((q) => [q.id, { status: "verified" }])) });
  const run = (results) => {
    const entries = [];
    return results.map((ok, i) => { const q = pickQuestion(c, entries, "a"); entries.push(entry(q.id, ok, i + 1)); return q; });
  };
  it("climbs to hard questions within three right answers", () => {
    expect(run([T, T, T, T, T]).map((q) => q.difficulty)).toEqual([1, 2, 3, 3, 3]);
  });
  it("eases off after a miss", () => {
    expect(run([T, F, T]).map((q) => q.difficulty)).toEqual([1, 2, 1]);
    expect(targetLevel([entry("a-1", F, 1)], "a")).toBe(1);
  });
  it("shows every kind once before repeating, and never repeats back to back", () => {
    const ids = run(Array(40).fill(T)).map((q) => q.id);
    expect(new Set(ids.slice(0, 8)).size).toBe(8);
    ids.forEach((id, i) => i && expect(id).not.toBe(ids[i - 1]));
  });
});

describe("girlfriend mode", () => {
  const real = buildContent(loadRaw());
  const easyRun = (c, id, n, ok = () => true, start = []) => {
    const entries = [...start];
    return Array.from({ length: n }, (_, i) => {
      const q = pickQuestion(c, entries, id, true);
      entries.push({ q: q.id, c: id, ok: ok(i), t: 1000 + i, easy: true });
      return q;
    });
  };
  it("takes ten right answers to go up a level, and a miss drops one", () => {
    const right = (n) => Array.from({ length: n }, (_, i) => ({ q: "a-1", c: "a", ok: true, t: i, easy: true }));
    expect([0, 9, 10, 19, 20].map((n) => targetLevel(right(n), "a", true))).toEqual([1, 1, 2, 2, 3]);
    expect(targetLevel([...right(10), { q: "a-1", c: "a", ok: false, t: 99, easy: true }], "a", true)).toBe(1);
  });
  it("ignores normal answers when choosing a level, and the other way round", () => {
    const normal = log("a", Array(12).fill(T));
    expect(targetLevel(normal, "a", true)).toBe(1);
    expect(targetLevel(normal.map((e) => ({ ...e, easy: true })), "a")).toBe(1);
  });
  it("starts with the easiest questions each real concept has, without back to back repeats", () => {
    for (const { id } of real.concepts) {
      const got = easyRun(real, id, 10);
      got.forEach((q, i) => i && expect(q.id).not.toBe(got[i - 1].id));
      const kinds = (d) => new Set(real.live[id].filter((q) => q.difficulty <= d).map((q) => q.family)).size;
      const cap = [1, 2, 3].find((d) => kinds(d) >= CONFIG.easy.minKinds) ?? 3;
      expect(Math.max(...got.map((q) => q.difficulty)), id).toBeLessThanOrEqual(cap);
    }
  });
  it("shares progress, tags its answers and survives a reload", () => {
    const s = play(content, { ...emptyState(), easy: true }, 12, day(1)).state;
    expect(s.log.every((e) => e.easy)).toBe(true);
    expect(analyze(content, setEasy(s, false))).toEqual(analyze(content, s));
    expect(readState(JSON.parse(JSON.stringify(s))).easy).toBe(true);
    expect(setEasy(s, false).current).toBe(null);
  });
});
