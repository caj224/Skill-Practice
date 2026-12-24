import { describe, expect, it } from "vitest";
import { check } from "../scripts/checks.mjs";
import { loadRaw } from "../scripts/load-content.mjs";
import { advanceCase, answerCase, caseOpen, caseOver, caseRun, startCase } from "../src/engine/cases.js";
import { buildContent } from "../src/engine/content.js";
import { nextItem } from "../src/engine/practice.js";
import { analyze, emptyState, mergeStates, readState } from "../src/engine/progress.js";

const raw = loadRaw();
const content = buildContent(raw);
const [first] = content.cases;
const ready = { ...emptyState(), cards: Object.fromEntries(content.concepts.map((c) => [c.id, 1])) };

function run(state, c, n, right = () => true, t0 = 1000) {
  for (let i = 0; i < n; i++) {
    const ok = right(i);
    state = advanceCase(answerCase(state, c.id, { ok, a: ok ? c.steps[i].answer : (c.steps[i].answer + 1) % c.steps[i].choices.length }, t0 + i), c.id, t0 + i);
  }
  return state;
}

describe("strategy cases", () => {
  it("has five reviewed cases that don't all end the same way", () => {
    expect(content.cases).toHaveLength(5);
    expect(new Set(content.cases.map((c) => c.steps.at(-1).answer)).size).toBe(3);
  });

  it("opens only once every idea it uses has been met", () => {
    expect(caseOpen(emptyState(), first)).toBe(false);
    const cards = Object.fromEntries(first.uses.map((id) => [id, 1]));
    expect(caseOpen({ ...emptyState(), cards }, first)).toBe(true);
    delete cards[first.uses[0]];
    expect(caseOpen({ ...emptyState(), cards }, first)).toBe(false);
  });

  it("picks up halfway after a reload, separately for each case", () => {
    let state = run(startCase(ready, first), first, 2);
    state = run(startCase(state, content.cases[1]), content.cases[1], 1);
    const back = readState(JSON.parse(JSON.stringify(state)));
    expect(caseRun(content, back, first)).toEqual(state.cases[first.id]);
    expect(caseRun(content, back, first).pos).toBe(2);
    expect(caseRun(content, back, content.cases[1]).pos).toBe(1);
  });

  it("keeps an answer that was given but not yet moved on from", () => {
    const state = answerCase(startCase(ready, first), first.id, { ok: false, a: 1 }, 5);
    const back = readState(JSON.parse(JSON.stringify(state)));
    expect(caseRun(content, back, first).items[0].answered).toEqual({ ok: false, a: 1 });
    expect(answerCase(back, first.id, { ok: true, a: 0 })).toBe(back); // no second try
    expect(advanceCase(startCase(ready, first), first.id).cases[first.id].pos).toBe(0); // no skipping
  });

  it("scores the run and keeps the score through a replay", () => {
    const state = run(startCase(ready, first), first, first.steps.length, (i) => i !== 1);
    expect(caseOver(state.cases[first.id])).toBe(true);
    expect(state.cases[first.id].done).toMatchObject({ right: first.steps.length - 1, total: first.steps.length });
    const again = startCase(state, first);
    expect(again.cases[first.id].pos).toBe(0);
    expect(again.cases[first.id].done.right).toBe(first.steps.length - 1);
  });

  it("counts toward concepts, and a miss brings the concept back in practice", () => {
    const state = run(startCase(ready, first), first, 1, () => false);
    const { concept } = first.steps[0];
    expect(analyze(content, state)[concept].attempts).toBe(1);
    expect(state.retries).toEqual([{ c: concept, at: 1 + 3 }]);
  });

  it("never serves a case step in normal practice", () => {
    const steps = new Set(content.cases.flatMap((c) => c.steps.map((s) => s.id)));
    for (const list of Object.values(content.live)) for (const q of list) expect(steps.has(q.id)).toBe(false);
    const state = run(startCase(ready, first), first, first.steps.length, () => false);
    expect(steps.has(nextItem(content, state, "all", 2000).id)).toBe(false);
  });

  it("starts over if the saved questions no longer match, and hides unreviewed cases", () => {
    const state = startCase(ready, first);
    state.cases[first.id].items[0] = { ...state.cases[first.id].items[0], id: "gone" };
    expect(caseRun(content, state, first)).toBe(null);
    const reviews = { ...raw.reviews };
    delete reviews[first.steps[0].id];
    expect(buildContent({ ...raw, reviews }).cases).toHaveLength(4);
  });

  it("merges backups without losing a finished case", () => {
    const done = run(startCase(ready, first), first, first.steps.length);
    expect(mergeStates(startCase(ready, first), done).cases[first.id].done.right).toBe(first.steps.length);
    expect(mergeStates(ready, done).cases[first.id].done.right).toBe(first.steps.length);
    expect(readState({ v: 2, cards: {}, log: [] }).cases).toEqual({});
  });

  it("is checked: verdict last, ideas listed, evidence present", () => {
    const broken = (change) => { const r = structuredClone(raw); change(r.cases[0]); return check(r).errors.join("\n"); };
    expect(broken((c) => { c.steps.pop(); })).toMatch(/ends with its only verdict/);
    expect(broken((c) => { c.uses = c.uses.filter((u) => u !== c.steps[0].concept); })).toMatch(/doesn't list/);
    expect(broken((c) => { c.steps[0].context = ""; })).toMatch(/missing context/);
    expect(broken((c) => { c.steps[0].context = "The p-value is 0.03."; })).toMatch(/uses "P-value" before/);
  });
});
