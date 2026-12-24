import React, { useEffect, useRef, useState } from "react";
import { isPassed, mergeStates, readState } from "../engine/progress.js";
import { advance, answer, buildSession, canResume } from "../engine/session.js";
import { content } from "./content.js";
import Question, { Feedback } from "./Question.jsx";
import { download, load, save } from "./store.js";

const REASONS = ["Wrong answer", "Confusing", "Typo", "Too easy", "Too hard"];
const trackTitle = (id) => content.tracks.find((t) => t.id === id).title;

// Opening the app always lands in a session: the unfinished one, or a new one.
function start() {
  const state = load();
  return canResume(content, state.session) ? state : { ...state, session: buildSession(content, state) };
}

export default function App() {
  const [state, setState] = useState(start);
  const [saved, setSaved] = useState(true);
  const [menu, setMenu] = useState(false);
  useEffect(() => { setSaved(save(state)); }, [state]);

  const { session } = state;
  const item = session.items[session.pos];
  const top = useRef(null);
  useEffect(() => { window.scrollTo(0, 0); top.current?.focus({ preventScroll: true }); }, [session.pos, session.startedAt]);

  const next = () => setState((s) => advance(s));
  const again = () => setState((s) => ({ ...s, session: buildSession(content, s) }));

  return (
    <div className="app">
      <header>
        <div className="bar" role="progressbar" aria-label="Session progress" aria-valuemin={0}
          aria-valuemax={session.items.length} aria-valuenow={session.pos}>
          <div style={{ width: `${(100 * session.pos) / Math.max(1, session.items.length)}%` }} />
        </div>
        <button type="button" className="menu-button" onClick={() => setMenu(true)}>Menu</button>
      </header>
      {!saved && <p className="alert">This browser isn't saving your progress. Use Menu, then Export, before you close the app.</p>}
      <main ref={top} tabIndex={-1} key={`${session.startedAt}-${session.pos}`}>
        {!item ? <Done state={state} onAgain={again} />
          : item.kind === "card" ? <Card concept={content.conceptById[item.concept]} onNext={next} />
          : <Quiz state={state} item={item} setState={setState} onNext={next} />}
      </main>
      {menu && <Menu state={state} setState={setState} onClose={() => setMenu(false)} />}
    </div>
  );
}

function Card({ concept, onNext }) {
  return (
    <>
      <p className="kind">New idea · {trackTitle(concept.track)}</p>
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

function Quiz({ state, item, setState, onNext }) {
  const q = content.questionById[item.id];
  const { answered } = state.session;
  const button = useRef(null);
  useEffect(() => { if (answered) button.current?.focus({ preventScroll: true }); }, [answered]);
  return (
    <>
      <Question q={q} item={item} answered={answered}
        onAnswer={(result) => setState((s) => answer(content, s, result))} />
      {answered && (
        <>
          <Feedback q={q} answered={answered} source={content.sources[q.source]}>
            <Report id={q.id} onReport={(why) =>
              setState((s) => ({ ...s, reports: [...s.reports, { q: q.id, why, t: Date.now() }] }))} />
          </Feedback>
          <div className="dock"><button ref={button} type="button" className="primary" onClick={onNext}>Continue</button></div>
        </>
      )}
    </>
  );
}

function Report({ onReport }) {
  const [step, setStep] = useState("idle");
  const reasons = useRef(null);
  useEffect(() => { if (step === "ask") reasons.current.scrollIntoView({ block: "nearest" }); }, [step]);
  if (step === "sent") return <p className="hint" role="status">Reported. You'll find it in the menu.</p>;
  if (step === "idle") return <button type="button" className="link" onClick={() => setStep("ask")}>Report question</button>;
  return (
    <div ref={reasons} className="reasons" role="group" aria-label="What's wrong with this question?">
      {REASONS.map((r) => <button key={r} type="button" onClick={() => { onReport(r); setStep("sent"); }}>{r}</button>)}
      <button type="button" className="link" onClick={() => setStep("idle")}>Cancel</button>
    </div>
  );
}

function Done({ state, onAgain }) {
  const { session, log } = state;
  const answers = log.filter((e) => e.t >= session.startedAt);
  const right = answers.filter((e) => e.ok).length;
  const missed = [...new Set(answers.filter((e) => !e.ok).map((e) => e.c))].map((id) => content.conceptById[id]).filter(Boolean);
  const touched = [...new Set(answers.map((e) => e.c))];
  const before = log.filter((e) => e.t < session.startedAt);
  const passed = touched.filter((id) => isPassed(log, id) && !isPassed(before, id)).map((id) => content.conceptById[id]);
  return (
    <>
      <p className="kind">Session done</p>
      <h1>{right} of {answers.length} correct</h1>
      {passed.length > 0 && <><h2>Passed</h2><ul>{passed.map((c) => <li key={c.id}>{c.title}</li>)}</ul></>}
      {missed.length > 0 && <><h2>Worth another look</h2>{missed.map((c) => (
        <details key={c.id}><summary>{c.title}</summary><p>{c.card.definition}</p></details>))}</>}
      <div className="dock"><button type="button" className="primary" onClick={onAgain}>Start another session</button></div>
    </>
  );
}

function Menu({ state, setState, onClose }) {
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
    const merged = mergeStates(state, data);
    setState((s) => mergeStates(s, data));
    setNote(`Added ${merged.log.length - state.log.length} answers from the backup.`);
  };
  const copyReports = async () => {
    const text = state.reports.map((r) => `${r.q}: ${r.why}`).join("\n");
    try { await navigator.clipboard.writeText(text); setNote("Reports copied."); }
    catch { setNote("Couldn't copy. Your reports are in the exported backup too."); }
  };

  return (
    <dialog ref={ref} onClose={onClose} aria-label="Menu">
      <h1>Skill Practice</h1>
      <p>{state.log.length} answers so far. Progress saves after every tap, so you can close the app anytime.</p>
      <h2>Backup</h2>
      <p>Progress lives only on this device. Importing adds to what's here and never removes anything.</p>
      <div className="row">
        <button type="button" onClick={() => download(state)}>Export</button>
        <label className="button">Import<input type="file" accept="application/json,.json" onChange={importFile} /></label>
      </div>
      <h2>Reported questions</h2>
      {state.reports.length === 0 ? <p>None yet.</p> : (
        <>
          <ul>{state.reports.map((r) => <li key={r.t}>{content.questionById[r.q]?.stem ?? r.q} <b>{r.why}</b></li>)}</ul>
          <button type="button" onClick={copyReports}>Copy reports</button>
        </>
      )}
      <p className="hint" role="status">{note}</p>
      <button type="button" className="primary" onClick={() => ref.current.close()}>Back to practice</button>
    </dialog>
  );
}
