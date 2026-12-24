// Joins the raw content files into lookup tables. Used by the app, the
// validator and the tests, so it must not touch the DOM or the file system.
export function buildContent({ tracks, units, terms, sources, reviews }) {
  const unitById = Object.fromEntries(units.map((u) => [u.id, u]));
  const ordered = tracks.flatMap((t) => t.units.map((id) => unitById[id]).filter(Boolean));
  const concepts = ordered.flatMap((u) =>
    u.concepts.map((c) => ({ ...c, unit: u.id, track: u.track })));
  const conceptById = Object.fromEntries(concepts.map((c) => [c.id, c]));
  const questions = ordered.flatMap((u) =>
    u.questions.map((q) => ({
      ...q,
      unit: u.id,
      track: u.track,
      prerequisites: conceptById[q.concept]?.prerequisites ?? [],
      status: reviews[q.id]?.status ?? "draft",
    })));
  return {
    tracks, units: ordered, terms, sources, concepts, conceptById, questions,
    questionById: Object.fromEntries(questions.map((q) => [q.id, q])),
  };
}

// Only questions that passed the separate review are ever shown.
export const liveQuestions = (content, conceptId) =>
  content.questions.filter((q) => q.concept === conceptId && q.status === "verified");
