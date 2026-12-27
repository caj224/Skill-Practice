# Plan

## Milestones
1. **Done:** session loop, saved progress, first units of Probability and Strategy evaluation
2. **Done:** main menu, endless practice, single-unit practice, spaced repetition, unit mastery locks,
   test-out, pre-generated number variants
3. Vocabulary deck, vocab-only mode, fuller progress view (terms learned, what unlocks next)
4. **In progress:** remaining beginner units, one track at a time. Added so far: conditional probability
   and Bayes, expected value and variance, common distributions, backtest flaws,
   betting and arbitrage (3 units), linear algebra (2 units), statistics (3 units)
5. Intermediate and advanced units, in batches

## Next, one at a time
1. **Done:** units open on passing instead of mastery
2. **Done:** Statistics, beginner units: sampling, confidence intervals, tests and p-values, power, multiple testing
3. **Done:** Strategy validation: out-of-sample, walk-forward, purged cross-validation, embargo
4. **Done:** Vocab-only mode from `terms.json`, both directions, seen cards only, with its own repetition
5. **Done:** Strategy cases: a "case" type with 4 to 6 linked questions about one backtest; 5 cases
6. Mistake patterns: misconception tags on wrong choices, most repeated ones, practice button
7. Play cards: optional sliders on concept cards

## Decisions
- No sessions: the app opens on a main menu, and practice runs until you stop.
- A failed test-out can be retried the next day, because answers are shown as you go.
- Opened units and concepts never lock again, even if accuracy slips.
- A concept is passed after 3 of its last 4 answers are correct. That opens the next concepts in
  its unit, and passing every concept in a unit (or testing out) opens the units that require it.
- No confidence prompt ("Sure / Guessing"): missed concepts already come back for review.
- Mastery is a separate status that unlocks nothing: 85% over 10+ attempts on 3+ days.
  Testing out skips the 3 days.
- Number variants are generated ahead of time and checked in code, never at run time.
- Difficulty follows the learner: a right answer moves a concept up a level, a miss moves it down.
  New units need hard questions for every concept.
- Girlfriend mode (a switch on the home page) feeds the easiest questions and needs 10 net right answers
  on a concept to go up a level. Progress is shared, but each mode tracks its own difficulty. Test-outs,
  cases and vocabulary are unchanged.
- Vocabulary has its own answer log and review schedule and never counts toward concepts. Terms marked
  `near` in `terms.json` mean almost the same, so they are never offered against each other.
- Strategy cases are in `content/cases.json`. Their steps go through the same checks and review as other
  questions and count toward concepts, but only appear inside their case. A case opens once the cards for
  every idea it uses have been read.
- Crypto (track 11) covers perps, general DEX ideas and cryptography basics (hashing,
  keys, RSA, signatures). No liquidity-provider material.

## Skill tree
| Track | Units | Opens after |
|---|---|---|
| 1. Probability | Chance and counting; conditional and Bayes; expected value and variance; distributions | Open at start |
| 10. Strategy evaluation | Measuring performance; backtest flaws; validation; significance; refinement; scenarios | Open at start; significance needs Statistics and Simulation |
| 2. Statistics | Sampling and confidence intervals; tests and p-values; power and multiple testing | Expected value |
| 9. Trading intuition | Edge; sizing and Kelly; market making; adverse selection | Expected value |
| 5. Fixed income | Price and yield; duration; convexity and curve; swaps | Returns |
| 4. Simulation | Monte Carlo; bootstrap; permutation | Sampling |
| 3. Regression and time series | OLS; diagnostics and overfitting; autocorrelation and stationarity | Statistical tests |
| 6. Options | Futures and payoffs; parity; Greeks; hedging | Returns, expected value |
| 7. Volatility | Realized and implied; skew and term structure; GARCH | Greeks, autocorrelation |
| 8. Stochastic calculus | Random walks; Brownian motion; Ito; Black-Scholes | Distributions, Greeks |
| 12. Betting and arbitrage | Odds and edge; prediction markets; arbitrage | Expected value |
| 13. Linear algebra | Vectors and matrices; covariance, eigenvectors and PCA | Open at start |
| 11. Crypto | Cryptography basics; how DEXs work; perps and funding | Returns; perps need Futures |

## Topic notes
Topics for later units. No questions written yet.

**From the MIT Sloan Business Club Quant Bible.** Topics only: write original questions and
verify answers elsewhere, since it contains errors.
- Probability: linearity of expectation, indicator variables, stopping games
- Statistics: law of large numbers, central limit theorem, what a confidence interval does and
  doesn't mean
- Regression: assumptions, multicollinearity, omitted variable bias, bias-variance, ridge vs lasso
- Trading: quoting a market, spread width and uncertainty, skewing quotes for inventory, updating
  after a trade, tracking position and P&L

**Strategy evaluation, "test the claim" scenarios** based on common chart-trading advice.
Never present chart patterns as proven signals.
- Turn a vague rule ("buy the breakout") into one precise enough to test
- Hand-picked charts, hindsight-drawn lines, one big winner as proof
- "More confirmations are better": more rules means more ways to overfit
- Win rate without payoff size; a pattern with no baseline to compare to
- Position size from maximum loss and stop distance; stops can slip

**From Amy Khaldoun, ["The Only Way to Become a Good Quant"](https://akhaldoun.substack.com/p/the-only-way-to-become-a-good-quant).**
Topics only: write original questions and verify answers elsewhere. Some of its figures are loose,
such as how many years it takes to pin down a Sharpe ratio.
- Strategy evaluation, reading a result: compare with a matched random benchmark, error bars on the
  Sharpe ratio, effective sample size, counting trials and the deflated Sharpe ratio, dropping the
  best days, factor exposure, cost sensitivity, splitting by market regime, capacity
- Strategy cases: write the hypothesis before the test, try to break your own result, decide when
  to kill an idea; momentum with costs, pairs trading, and crypto funding carry as case ideas
- Probability and trading intuition: quick order-of-magnitude estimates, forecasting with
  probabilities and scoring them later, asking who is forced to trade and why
- Volatility: fat tails against the normal distribution, the implied volatility smile
- Regression and time series: cointegration
- Linear algebra: mean-variance portfolios, shrinkage, equal weight as a hard benchmark to beat
- Simulation: many random strategies as a baseline, control variates
- Trading: order books, slippage growing with order size, volume and dollar bars
- Crypto: perp funding and liquidations
- Outside the app, since they need code: its project list, Python and SQL, building a backtester

Don't add the source PDFs to the repo.
