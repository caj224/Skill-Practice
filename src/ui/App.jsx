import React, { useEffect, useRef, useState } from "react";
import { advanceTest, allowedMisses, answer, answerTest, canTest, nextItem, readCard, setEasy, startTest, testResult, validItem } from "../engine/practice.js";
import { analyze, dayKey, mergeStates, readState, statusOf, unitMastered, unitOpen, unitPassed } from "../engine/progress.js";
import { advanceCase, answerCase, caseOpen, caseOver, caseRun, startCase } from "../engine/cases.js";
import { answerVocab, nextVocab, validVocab, vocabQuestion, vocabStats } from "../engine/vocab.js";
import { content } from "./content.js";
import Question, { Feedback } from "./Question.jsx";
import { download, load, save } from "./store.js";

const REASONS = ["Wrong answer", "Confusing", "Typo", "Too easy", "Too hard"];
const STATUS = { mastered: "Mastered", passed: "Passed", learning: "Learning", ready: "Up next" };
const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const trackOf = (id) => content.tracks.find((t) => t.id === id);
const answersToday = (log) => { const day = dayKey(Date.now()); return log.filter((e) => dayKey(e.t) === day).length; };

// Pages live in the address (#/practice, #/unit/prob-1), so the phone's back button works.
function useRoute() {
  const read = () => location.hash.replace(/^#\/?/, "").split("/");
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return route;
}

export default function App() {
  const [state, setState] = useState(load);
  const [saved, setSaved] = useState(true);
  const [page, unitId, sub] = useRoute();
  useEffect(() => { setSaved(save(state)); }, [state]);
  useEffect(() => { document.documentElement.dataset.theme = state.theme; }, [state.theme]);
  useEffect(() => { window.scrollTo(0, 0); }, [page, unitId, sub]);

  const unit = content.unitById[unitId];
  const props = { state, setState };
  return (
    <div className="app">
      {!saved && <p className="alert">This browser isn't saving your progress. Export a backup from Settings before you close the app.</p>}
      {page === "practice" ? <Practice {...props} scope="all" />
        : page === "vocab" ? <Vocab {...props} />
        : page === "cases" ? <Cases {...props} />
        : page === "case" && content.cases.some((c) => c.id === unitId) ? <Case {...props} data={content.cases.find((c) => c.id === unitId)} />
        : page === "unit" && unit && sub === "practice" ? <Practice {...props} scope={unit.id} />
        : page === "unit" && unit && sub === "test" ? <Test {...props} unit={unit} />
        : page === "unit" && unit ? <Unit {...props} unit={unit} />
        : <Home {...props} />}
    </div>
  );
}

// ---------- home ----------
function Home({ state, setState }) {
  const [settings, setSettings] = useState(false);
  const stats = analyze(content, state);
  const all = Object.values(stats);
  const due = all.filter((r) => r.due !== null && r.due <= Date.now()).length;
  const weakest = content.concepts.filter((c) => stats[c.id].attempts >= 3 && !stats[c.id].mastered && stats[c.id].accuracy < 0.85)
    .sort((a, b) => stats[a.id].accuracy - stats[b.id].accuracy).slice(0, 3);
  const ready = content.tracks.filter((t) => t.units.length);
  const soon = content.tracks.filter((t) => !t.units.length);
  return (
    <>
      <header>
        <h1>Skill Practice</h1>
        <button type="button" onClick={() => setSettings(true)}>Settings</button>
      </header>
      <main>
        <a className="button primary" href="#/practice">{state.log.length ? "Keep practicing" : "Start practicing"}</a>
        <p className="hint">
          {due ? `${count(due, "concept")} due for review, mixed with new ideas.` : "A mix of new ideas and review. Stop whenever you like."}
        </p>
        <button type="button" className="mode" aria-pressed={state.easy} onClick={() => setState((s) => setEasy(s, !s.easy))}>
          <span><b>Girlfriend mode</b><small>Easy questions that get harder very slowly</small></span>
          <span>{state.easy ? "On" : "Off"}</span>
        </button>
        <ul className="stats">
          <li><b>{answersToday(state.log)}</b>answered today</li>
          <li><b>{all.filter((r) => r.passed).length}/{all.length}</b>passed</li>
          <li><b>{all.filter((r) => r.mastered).length}/{all.length}</b>mastered</li>
        </ul>
        <VocabLink state={state} />
        {ready.map((t) => (
          <section key={t.id}>
            <h2 className="section">{t.title}</h2>
            {t.units.map((id) => <UnitLink key={id} unit={content.unitById[id]} stats={stats} />)}
            {t.id === "strategy" && <CasesLink state={state} />}
          </section>
        ))}
        {weakest.length > 0 && (
          <section>
            <h2 className="section">Weakest concepts</h2>
            <ul className="concepts">{weakest.map((c) => (
              <li key={c.id}><a className="line" href={`#/unit/${c.unit}`}>{c.title}<small>{Math.round(stats[c.id].accuracy * 100)}% lately</small></a></li>
            ))}</ul>
          </section>
        )}
        <h2 className="section">Coming later</h2>
        <p className="soon">{soon.map((t) => t.title).join(", ")}</p>
      </main>
      {settings && <Settings state={state} setState={setState} onClose={() => setSettings(false)} />}
    </>
  );
}

function VocabLink({ state }) {
  const { total, known, due } = vocabStats(content, state);
  return (
    <a className="unit vocab" href="#/vocab">
      <span className="top"><b>Vocabulary</b><small>{due ? `${due} due` : ""}</small></span>
      {total ? (
        <>
          <div className="bar" aria-hidden="true"><div style={{ width: `${(100 * known) / total}%` }} /></div>
          <small>{known} of {total} terms known</small>
        </>
      ) : <small>Opens once you've read a few cards</small>}
    </a>
  );
}

function CasesLink({ state }) {
  const done = content.cases.filter((c) => state.cases[c.id]?.done).length;
  return (
    <a className="unit" href="#/cases">
      <span className="top"><b>Strategy cases</b><small>{content.cases.some((c) => caseOpen(state, c)) ? "" : "Locked"}</small></span>
      <div className="bar" aria-hidden="true"><div style={{ width: `${(100 * done) / content.cases.length}%` }} /></div>
      <small>{done} of {content.cases.length} finished</small>
    </a>
  );
}

function progressOf(unit, stats) {
  const rows = unit.concepts.map((c) => stats[c.id]);
  return { total: rows.length, mastered: rows.filter((r) => r.mastered).length, passed: rows.filter((r) => r.passed).length };
}

function Progress({ unit, stats }) {
  const { total, mastered, passed } = progressOf(unit, stats);
  return (
    <>
      <div className="bar" aria-hidden="true">
        <div style={{ width: `${(100 * mastered) / total}%` }} />
        <div className="partial" style={{ width: `${(100 * Math.max(0, passed - mastered)) / total}%` }} />
      </div>
      <small>{passed} of {total} passed, {mastered} mastered</small>
    </>
  );
}

function UnitLink({ unit, stats }) {
  const label = unitMastered(content, stats, unit.id) ? "Mastered" : unitOpen(content, stats, unit.id) ? "" : "Locked";
  return (
    <a className="unit" href={`#/unit/${unit.id}`}>
      <span className="top"><b>{unit.title}</b><small>{label}</small></span>
      <Progress unit={unit} stats={stats} />
    </a>
  );
}

// ---------- one unit ----------
function Unit({ state, setState, unit }) {
  const stats = analyze(content, state);
  const open = unitOpen(content, stats, unit.id);
  const testable = canTest(state, unit.id);
  const resume = state.test?.unit === unit.id && !testResult(state.test);
  const begin = () => {
    if (!resume) setState((s) => startTest(content, s, unit.id));
    location.hash = `#/unit/${unit.id}/test`;
  };
  return (
    <>
      <Top note={trackOf(unit.track).title} />
      <main>
        <h1>{unit.title}</h1>
        <div className="unit-progress"><Progress unit={unit} stats={stats} /></div>
        <div className="stack">
          {open ? <a className="button primary" href={`#/unit/${unit.id}/practice`}>Practice this unit</a>
            : <p>Locked for now. To open it, pass every concept in {unit.requires.filter((r) => !unitPassed(content, stats, r)).map((r, i) => (
              <React.Fragment key={r}>{i > 0 && " and "}<a href={`#/unit/${r}`}>{content.unitById[r].title}</a></React.Fragment>))}, or test out.</p>}
          {!unitMastered(content, stats, unit.id) && (testable
            ? <button type="button" onClick={begin}>{resume ? "Continue the test-out" : "Test out of this unit"}</button>
            : <p className="hint">You can try the test-out again tomorrow.</p>)}
        </div>
        <h2 className="section">Concepts</h2>
        <ul className="concepts">
          {unit.concepts.map((c) => {
            const status = statusOf(content, stats, { ...c, unit: unit.id });
            const needs = c.prerequisites.filter((p) => !stats[p].everPassed).map((p) => content.conceptById[p].title);
            const note = STATUS[status] ?? (needs.length ? `Needs ${needs.join(" and ")}` : "Locked");
            return (
              <li key={c.id} className={status}>
                {stats[c.id].seen ? (
                  <details>
                    <summary>{c.title}<small>{note}</small></summary>
                    <p>{c.card.definition}</p><p>{c.card.example}</p>
                  </details>
                ) : <div className="line">{c.title}<small>{note}</small></div>}
              </li>
            );
          })}
        </ul>
        <p className="hint">Passed means 3 of your last 4 answers were right. Mastered means 85% right over 10 or more answers, on at least 3 days. Passing every concept opens the units that build on this one.</p>
      </main>
    </>
  );
}

// ---------- practice: one item after another, for as long as you like ----------
function Top({ note, back = "#/", label = "Home" }) {
  return <header><a className="button" href={back}>{label}</a><span>{note}</span></header>;
}

function Practice({ state, setState, scope }) {
  const { current } = state;
  const usable = validItem(content, current) && current.scope === scope;
  const next = () => setState((s) => ({ ...s, current: nextItem(content, s, scope) }));
  // Come back to an unanswered question, but never to one already done.
  const [ready, setReady] = useState(false);
  useEffect(() => { if (!usable || current.answered) next(); setReady(true); }, [scope]);

  const key = usable ? `${current.id ?? current.concept}-${state.log.length - (current.answered ? 1 : 0)}` : "none";
  const top = useRef(null);
  useEffect(() => { window.scrollTo(0, 0); top.current?.focus({ preventScroll: true }); }, [key]);

  const back = scope === "all" ? {} : { back: `#/unit/${scope}`, label: "Back" };
  return (
    <>
      <Top {...back} note={`${state.easy ? "Girlfriend mode · " : ""}${answersToday(state.log)} answered today`} />
      <main ref={top} tabIndex={-1} key={key}>
        {!ready ? null : !usable ? <p>Nothing to practice here yet. This unit is still locked.</p>
          : current.kind === "card" ? (
            <Card concept={content.conceptById[current.concept]}
              onNext={() => setState((s) => { const read = readCard(s); return { ...read, current: nextItem(content, read, scope) }; })} />
          ) : <Asked item={current} setState={setState} onNext={next} onAnswer={(r) => setState((s) => answer(content, s, r))} />}
      </main>
    </>
  );
}

function Card({ concept, onNext }) {
  return (
    <>
      <p className="kind">New idea · {trackOf(concept.track).title}</p>
      <h1>{concept.title}</h1>
      <p className="definition">{concept.card.definition}</p>
      <h2>Example</h2>
      <p>{concept.card.example}</p>
      <h2>Why a trader cares</h2>
      <p>{concept.card.trader}</p>
      <div className="dock"><button type="button" className="primary" onClick={onNext}>Got it, quiz me</button></div>
    </>
  );
}

function Asked({ item, q = content.questionById[item.id], setState, onAnswer, onNext }) {
  const { answered } = item;
  const button = useRef(null);
  useEffect(() => { if (answered) button.current?.focus({ preventScroll: true }); }, [answered]);
  return (
    <>
      <Question q={q} item={item} answered={answered} onAnswer={onAnswer} />
      {answered && (
        <>
          <Feedback q={q} answered={answered} source={content.sources[q.source]}>
            <Report onReport={(why) =>
              setState((s) => ({ ...s, reports: [...s.reports, { q: q.id, why, t: Date.now() }] }))} />
          </Feedback>
          <div className="dock"><button ref={button} type="button" className="primary" onClick={onNext}>Next</button></div>
        </>
      )}
    </>
  );
}

function Report({ onReport }) {
  const [step, setStep] = useState("idle");
  const reasons = useRef(null);
  useEffect(() => { if (step === "ask") reasons.current.scrollIntoView({ block: "nearest" }); }, [step]);
  if (step === "sent") return <p className="hint" role="status">Reported. You'll find it in Settings.</p>;
  if (step === "idle") return <button type="button" className="link" onClick={() => setStep("ask")}>Report question</button>;
  return (
    <div ref={reasons} className="reasons" role="group" aria-label="What's wrong with this question?">
      {REASONS.map((r) => <button key={r} type="button" onClick={() => { onReport(r); setStep("sent"); }}>{r}</button>)}
      <button type="button" className="link" onClick={() => setStep("idle")}>Cancel</button>
    </div>
  );
}

// ---------- vocabulary: its own endless practice, kept out of concept progress ----------
function Vocab({ state, setState }) {
  const item = validVocab(content, state.vocabItem) ? state.vocabItem : null;
  const next = () => setState((s) => ({ ...s, vocabItem: nextVocab(content, s) }));
  const [ready, setReady] = useState(false);
  useEffect(() => { if (!item || item.answered) next(); setReady(true); }, []);

  const key = item ? `${item.term}-${item.dir}-${state.vocab.length - (item.answered ? 1 : 0)}` : "none";
  const top = useRef(null);
  useEffect(() => { window.scrollTo(0, 0); top.current?.focus({ preventScroll: true }); }, [key]);
  const { total, known } = vocabStats(content, state);
  return (
    <>
      <Top note={total ? `${known} of ${total} terms known` : "Vocabulary"} />
      <main ref={top} tabIndex={-1} key={key}>
        {!ready ? null : !item ? (
          <>
            <h1>Vocabulary</h1>
            <p>This quizzes you on terms from cards you've already read. Read a few cards in practice first, then come back.</p>
            <a className="button primary" href="#/practice">Go to practice</a>
          </>
        ) : <Asked item={{ ...item, order: item.options.map((_, i) => i) }} q={vocabQuestion(content, state, item)} setState={setState}
          onNext={next} onAnswer={(r) => setState((s) => answerVocab(s, r))} />}
      </main>
    </>
  );
}

// ---------- strategy cases ----------
function Cases({ state }) {
  return (
    <>
      <Top note="Strategy evaluation" />
      <main>
        <h1>Strategy cases</h1>
        <p>Each case is one backtest. Find the flaw, choose the next test, read the result, then keep it, fix it or kill it. You can stop halfway and carry on later.</p>
        {content.cases.map((c) => {
          const run = caseRun(content, state, c);
          const done = state.cases[c.id]?.done;
          const going = run && !caseOver(run) && (run.pos > 0 || run.items[0].answered);
          const needs = c.uses.filter((id) => !state.cards[id]).map((id) => content.unitById[content.conceptById[id].unit].title);
          const note = needs.length ? `Read the cards in ${[...new Set(needs)].join(" and ")} first`
            : going ? `Step ${run.pos + 1} of ${c.steps.length}` : done ? `${done.right} of ${done.total} right last time` : `${c.steps.length} steps`;
          const top = <><span className="top"><b>{c.title}</b><small>{needs.length ? "Locked" : going ? "In progress" : done ? "Finished" : ""}</small></span><small>{note}</small></>;
          return needs.length ? <div key={c.id} className="unit">{top}</div> : <a key={c.id} className="unit" href={`#/case/${c.id}`}>{top}</a>;
        })}
      </main>
    </>
  );
}

function Case({ state, setState, data }) {
  const open = caseOpen(state, data);
  const run = caseRun(content, state, data);
  const start = () => setState((s) => startCase(s, data));
  useEffect(() => { if (open && !run) start(); }, [open, !run]);
  const top = useRef(null);
  useEffect(() => { window.scrollTo(0, 0); top.current?.focus({ preventScroll: true }); }, [run?.pos]);
  const back = { back: "#/cases", label: "Cases" };
  if (!open) return <><Top {...back} note="Locked" /><main><p>This case uses ideas you haven't met yet. The list of cases says which units to start with.</p></main></>;
  if (!run) return null;
  const { pos, items, done } = run;
  const over = caseOver(run);
  return (
    <>
      <Top {...back} note={over ? "Finished" : `Step ${pos + 1} of ${items.length}`} />
      <main ref={top} tabIndex={-1} key={pos}>
        {over ? (
          <>
            <h1>{data.title}</h1>
            <p>You got {done.right} of {done.total} right. The call was to <b>{data.steps.at(-1).choices[data.steps.at(-1).answer].text.split(":")[0].toLowerCase()}</b> it.</p>
            <h2>What to remember</h2>
            <ul className="lessons">{data.steps.map((s, i) => (
              <li key={s.id}><b aria-label={items[i].answered.ok ? "right" : "missed"}>{items[i].answered.ok ? "✓" : "✕"}</b><span>{s.intuition}</span></li>
            ))}</ul>
            <button type="button" onClick={start}>Do this case again</button>
            <div className="dock"><a className="button primary" href="#/cases">Back to cases</a></div>
          </>
        ) : (
          <>
            {pos > 0 && (
              <details className="story">
                <summary>The story so far</summary>
                {data.steps.slice(0, pos).map((s) => <p key={s.id}>{s.context}</p>)}
              </details>
            )}
            <p className="context">{data.steps[pos].context}</p>
            <Asked item={items[pos]} setState={setState} onAnswer={(r) => setState((s) => answerCase(s, data.id, r))}
              onNext={() => setState((s) => advanceCase(s, data.id))} />
          </>
        )}
      </main>
    </>
  );
}

// ---------- test-out ----------
function Test({ state, setState, unit }) {
  const test = state.test?.unit === unit.id && state.test.items.every((i) => validItem(content, i)) ? state.test : null;
  const top = useRef(null);
  useEffect(() => { window.scrollTo(0, 0); top.current?.focus({ preventScroll: true }); }, [test?.pos]);
  const back = { back: `#/unit/${unit.id}`, label: "Back" };
  if (!test) return <><Top {...back} note="Test-out" /><main><p>This test isn't running. Go back to the unit to start it.</p></main></>;

  const item = test.items[test.pos];
  const result = testResult(test);
  const spare = allowedMisses(test) - test.wrong;
  // On a fatal miss, show that question's feedback first, then the result.
  const over = result === "passed" || (result === "failed" && !item?.answered);
  return (
    <>
      <Top {...back} note={over ? "Test-out" : `Question ${test.pos + 1} of ${test.items.length} · ${spare > 0 ? `${spare} ${spare === 1 ? "miss" : "misses"} allowed` : spare === 0 ? "no misses left" : "over the limit"}`} />
      <main ref={top} tabIndex={-1} key={test.pos}>
        {over ? (
          <>
            <h1>{result === "passed" ? "You tested out" : "Not this time"}</h1>
            <p>{result === "passed"
              ? `${unit.title} now counts as mastered. Its concepts will still come up for review now and then.`
              : `That's ${test.wrong} wrong, and passing allows ${allowedMisses(test)}. You can try again tomorrow. Practicing the unit will cover what you missed.`}</p>
            <div className="dock"><a className="button primary" href={result === "passed" ? "#/" : `#/unit/${unit.id}`}>{result === "passed" ? "Back to home" : "Back to the unit"}</a></div>
          </>
        ) : <Asked item={item} setState={setState} onAnswer={(r) => setState((s) => answerTest(s, r))} onNext={() => setState((s) => advanceTest(s))} />}
      </main>
    </>
  );
}

// ---------- settings ----------
function Settings({ state, setState, onClose }) {
  const ref = useRef(null);
  const [note, setNote] = useState("");
  useEffect(() => { ref.current.showModal(); }, []);

  const importFile = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    let data = null;
    try { data = readState(JSON.parse(await file.text())); } catch { /* handled below */ }
    if (!data) return setNote("That file isn't a Skill Practice backup. Nothing changed.");
    const added = mergeStates(state, data).log.length - state.log.length;
    setState((s) => mergeStates(s, data));
    setNote(`Added ${count(added, "answer")} from the backup.`);
  };
  const copyReports = async () => {
    const text = state.reports.map((r) => `${r.q}: ${r.why}`).join("\n");
    try { await navigator.clipboard.writeText(text); setNote("Reports copied."); }
    catch { setNote("Couldn't copy. Your reports are in the exported backup too."); }
  };

  return (
    <dialog ref={ref} onClose={onClose} aria-label="Settings">
      <h1>Settings</h1>
      <h2>Colors</h2>
      <div className="row" role="group" aria-label="Colors">
        {[["auto", "Match device"], ["light", "Light"], ["dark", "Dark"]].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={state.theme === id} onClick={() => setState((s) => ({ ...s, theme: id }))}>{label}</button>
        ))}
      </div>
      <h2>Backup</h2>
      <p>Progress lives only on this device. Importing adds to what's here and never removes anything.</p>
      <div className="row">
        <button type="button" onClick={() => download(state)}>Export</button>
        <label className="button">Import<input type="file" accept="application/json,.json" onChange={importFile} /></label>
      </div>
      <h2>Reported questions</h2>
      {state.reports.length === 0 ? <p>None yet.</p> : (
        <>
          <ul>{state.reports.map((r) => <li key={r.t}>{content.questionById[r.q]?.stem ?? r.q.replace(/^term:/, "Vocabulary: ")} <b>{r.why}</b></li>)}</ul>
          <button type="button" onClick={copyReports}>Copy reports</button>
        </>
      )}
      <p className="hint" role="status">{note}</p>
      <button type="button" className="primary" onClick={() => ref.current.close()}>Done</button>
    </dialog>
  );
}
