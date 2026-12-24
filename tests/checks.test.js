import { describe, expect, it } from "vitest";
import { check, parseNumber } from "../scripts/checks.mjs";
import { loadRaw } from "../scripts/load-content.mjs";

const broken = (change) => {
  const raw = structuredClone(loadRaw());
  change(raw, (id) => raw.units.flatMap((u) => u.questions).find((q) => q.id === id));
  return check(raw).errors.join("\n");
};

describe("content validator", () => {
  it("accepts the real content", () => expect(broken(() => {})).toBe(""));
  it("catches a wrong answer key", () =>
    expect(broken((_, q) => { q("s-return-1").answer = 1; })).toMatch(/check gives 20/));
  it("catches edits made after review", () =>
    expect(broken((_, q) => { q("s-return-1").stem += " Now?"; })).toMatch(/changed since it was reviewed/));
  it("catches a term used too early", () =>
    expect(broken((_, q) => { q("s-return-1").stem = "What is the Sharpe ratio?"; })).toMatch(/uses "Sharpe ratio" before/));
  it("catches vocabulary that gives itself away or clashes", () => {
    expect(broken((raw) => { raw.terms[0].definition = `An ${raw.terms[0].term} is one result.`; })).toMatch(/contains its own term/);
    expect(broken((raw) => { raw.terms[0].definition = raw.terms[1].definition; })).toMatch(/same wording as/);
    expect(broken((raw) => { raw.terms[0].near = ["nope"]; })).toMatch(/unknown near term/);
  });
  it("catches prerequisite cycles", () =>
    expect(broken((raw) => { raw.units[0].concepts[0].prerequisites = [raw.units[0].concepts[1].id]; })).toMatch(/cycle/));
  it("catches duplicate questions", () =>
    expect(broken((raw) => { raw.units[0].questions.push({ ...raw.units[0].questions[0], id: "copy" }); })).toMatch(/duplicate of/));
  it("catches a missing answer and an answer that stands out", () => {
    expect(broken((_, q) => { q("s-return-1").answer = 9; })).toMatch(/exactly one valid answer/);
    expect(broken((_, q) => { q("s-sharpe-3").choices[0].text = "It stays exactly the same because both parts double"; })).toMatch(/stands out/);
  });
  it("reads numbers the way they are written", () => {
    expect(parseNumber("−3")).toBe(-3);
    expect(parseNumber("$1,000")).toBe(1000);
    expect(parseNumber("3/8")).toBe(0.375);
  });
});
