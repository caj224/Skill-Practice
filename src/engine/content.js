// Joins the raw content files into lookup tables. Used by the app, the
// validator and the tests, so it must not touch the DOM or the file system.
export function buildContent({ tracks, units, variants = [], cases = [], terms, sources, reviews }) {
  const unitById = Object.fromEntries(units.map((u) => [u.id, { requires: [], ...u }]));
  const ordered = tracks.flatMap((t) => t.units.map((id) => unitById[id]).filter(Boolean));
  const concepts = ordered.flatMap((u) =>
    u.concepts.map((c) => ({ ...c, unit: u.id, track: u.track })));
  const conceptById = Object.fromEntries(concepts.map((c) => [c.id, c]));
  const questions = [...ordered.flatMap((u) => u.questions), ...variants, ...cases.flatMap((c) => c.steps.map((s) => ({ ...s, case: c.id })))]
    .filter((q) => conceptById[q.concept])
    .map((q) => {
      const { unit, track, prerequisites } = conceptById[q.concept];
      return { ...q, unit, track, prerequisites, family: q.family ?? q.id, status: reviews[q.id]?.status ?? "draft" };
    });
  // Only questions that passed the separate review are ever shown. Case steps only make sense in order,
  // so normal practice never picks them, and a case appears once all its steps are reviewed.
  const live = {};
  for (const q of questions) if (q.status === "verified" && !q.case) (live[q.concept] ??= []).push(q);
  return {
    tracks, units: ordered, unitById, terms, sources, concepts, conceptById, questions, live,
    cases: cases.filter((c) => c.steps.every((s) => reviews[s.id]?.status === "verified")),
    questionById: Object.fromEntries(questions.map((q) => [q.id, q])),
  };
}
