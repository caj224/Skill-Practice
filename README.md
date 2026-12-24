# Skill Practice

Quick quant drills that start from zero, all by tapping. The main menu shows topics and
progress. Practice is an endless mix of review and new ideas, across everything or inside
one unit; stop whenever you like. Everything runs in the browser, works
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
| `content/templates.json` | Number questions with parameters; `npm run variants` writes them to `variants.json` |
| `content/reviews.json` | Which questions passed review, tied to their exact text |
| `src/config.js` | Review mix and schedule, passing and mastery thresholds |
| `src/engine/` | Progress, scheduling and practice logic, no UI code |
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
