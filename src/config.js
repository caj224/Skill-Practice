// Every learning threshold lives here. Progress is recalculated from the answer
// log, so changing a number never loses history.
export const CONFIG = {
  mix: {
    newShare: 0.3,     // share of new material while reviews are due
    idleNewShare: 0.6, // ...and when nothing is due
    window: 10,        // measured over this many recent answers
    learning: 2,       // new concepts in progress at once
    backlog: 10,       // more due reviews than this pauses new concepts
  },
  retryGap: 3,                       // a missed concept returns after this many answers
  relapse: { misses: 2, window: 3 }, // this many recent misses also brings back a prerequisite
  pass: { correct: 3, window: 4 },   // passing opens the next concepts, and a fully passed unit opens later units
  mastery: { accuracy: 0.85, attempts: 10, days: 3 }, // a long-term goal; it unlocks nothing
  reviewDays: [1, 3, 7, 14, 30, 60], // each on-time correct review moves one step along
  missSteps: 2,                      // a miss moves this many steps back
  easy: {
    perLevel: 10, // girlfriend mode: net right answers on a concept before its questions get a level harder
    minKinds: 3,  // ...but always rotate at least this many kinds, borrowing the next easiest if needed
  },
  vocab: { minTerms: 4 },             // vocabulary opens once this many terms have been met
  testOut: { perConcept: 2, accuracy: 0.85, step: 1 }, // step: where its reviews start
};
