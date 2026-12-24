# Skill Practice

Quick quant drills that start from zero: tap-only questions, 2 to 5 minutes at a time.
Opening the app goes straight into a session. Everything runs in the browser, works
offline, and saves on the device (`localStorage`, key `skill-practice:v1`).

```bash
npm install
npm run dev        # local app
npm test           # engine and validator tests
npm run validate   # content checks (also run by every build)
npm run build      # static site in dist/
```

## Where things are

| Path | What it holds |
|---|---|
| `content/<track>/*.json` | Units: concept cards and questions |
| `content/tracks.json`, `terms.json`, `sources.json` | Track order, vocabulary, citations |
| `content/reviews.json` | Which questions passed review, tied to their exact text |
| `src/config.js` | Session size, passing and mastery thresholds |
| `src/engine/` | Progress and session logic, no UI code |
| `src/ui/` | Screens |
| `scripts/` | Validator and review tool |
| `docs/PLAN.md` | Skill tree and milestones |

## Adding questions

1. Add them to a unit file. Every choice needs a `why`. Numeric answers need a `check`
   expression that computes the answer. `prerequisites` and `track` come from the concept.
2. Run `npm run validate`. New questions are drafts and stay hidden.
3. Separately, check each answer against its cited source, then run
   `node scripts/review.mjs verified <id>`, or
   `node scripts/review.mjs flagged <id> "what is uncertain"` to keep it hidden.

Editing a reviewed question makes the build fail until it is reviewed again
(`review.mjs verified <id>`).
