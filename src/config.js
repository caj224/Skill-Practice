// Every learning threshold lives here. Progress is recalculated from the answer
// log, so changing a number never loses history.
export const CONFIG = {
  session: {
    size: 12,          // questions per normal session
    newShare: 0.3,     // share of a session given to a brand-new concept
    firstConcepts: 2,  // very first session: how many concepts to introduce...
    firstQuestions: 5, // ...and how many questions on each
    retryGap: 3,       // a missed concept comes back this many items later
  },
  // Passing a concept opens the next concepts inside a unit.
  pass: { correct: 3, window: 4 },
  // Mastering a unit's concepts will unlock later units (milestone 2).
  mastery: { accuracy: 0.85, minAttempts: 10, minDays: 3 },
};
