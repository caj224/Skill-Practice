import React, { useEffect, useRef, useState } from "react";
import Chart from "./Chart.jsx";

const LABELS = { choice: "Pick one", "true-false": "True or false", match: "Match the pairs", bigger: "Which is bigger",
  effect: "What happens", chart: "Read the chart", flaw: "Spot the flaw", verdict: "Keep, fix or kill?",
  meaning: "Vocabulary · What does it mean?", term: "Vocabulary · Which term is it?" };

export default function Question({ q, item, answered, onAnswer }) {
  return (
    <>
      <p className="kind">{LABELS[q.type]}{item.retry && " · second look"}</p>
      <h1 className="stem">{q.stem}</h1>
      {q.chart && <Chart chart={q.chart} />}
      {q.type === "match"
        ? <Match q={q} order={item.order} done={!!answered} onAnswer={onAnswer} />
        : <Choices q={q} order={item.order} answered={answered} onAnswer={onAnswer} />}
    </>
  );
}

function Choices({ q, order, answered, onAnswer }) {
  return (
    <div className="choices">
      {order.map((i) => {
        const mark = !answered ? "" : i === q.answer ? "right" : i === answered.a ? "wrong" : "dim";
        return (
          <button key={i} type="button" className={`choice ${mark}`} disabled={!!answered}
            onClick={() => onAnswer({ ok: i === q.answer, a: i })}>
            <span>{q.choices[i].text}</span>
            {mark === "right" && <b aria-label="correct answer">✓</b>}
            {mark === "wrong" && <b aria-label="your answer">✕</b>}
          </button>
        );
      })}
    </div>
  );
}

// Tap a term, then its meaning. Finishing without a mistake counts as correct.
function Match({ q, order, done, onAnswer }) {
  const [picked, setPicked] = useState(null);
  const [matched, setMatched] = useState([]);
  const [misses, setMisses] = useState([]);
  const isDone = (i) => done || matched.includes(i);
  const last = misses.at(-1);

  const choose = (def) => {
    if (picked === null) return;
    if (def === picked) {
      const next = [...matched, def];
      setMatched(next);
      if (next.length === q.pairs.length) onAnswer({ ok: misses.length === 0, a: misses.length, misses });
    } else setMisses([...misses, [picked, def]]);
    setPicked(null);
  };

  return (
    <>
      <div className="match">
        <div>
          {q.pairs.map((p, i) => (
            <button key={i} type="button" className={`choice ${isDone(i) ? "right" : picked === i ? "picked" : ""}`}
              disabled={isDone(i)} aria-pressed={picked === i} onClick={() => setPicked(i)}>{p.term}</button>
          ))}
        </div>
        <div>
          {order.map((i) => (
            <button key={i} type="button" className={`choice ${isDone(i) ? "right" : ""}`}
              disabled={isDone(i) || picked === null} onClick={() => choose(i)}>{q.pairs[i].definition}</button>
          ))}
        </div>
      </div>
      {!done && (
        <p className="hint" aria-live="polite">
          {picked !== null ? `Now tap the meaning of "${q.pairs[picked].term}".`
            : last ? `"${q.pairs[last[1]].definition}" isn't "${q.pairs[last[0]].term}". Tap a term to try again.`
            : "Tap a term, then its meaning."}
        </p>
      )}
    </>
  );
}

const bare = (text) => text.replace(/\.$/, "");

export function Feedback({ q, answered, source, children }) {
  const right = q.choices?.[q.answer];
  const ref = useRef(null);
  // Long questions push this below the fold, so bring it into view.
  useEffect(() => { ref.current.scrollIntoView({ block: "nearest" }); }, []);
  return (
    <section ref={ref} className={`feedback ${answered.ok ? "good" : "bad"}`} aria-live="polite">
      <h2>{answered.ok ? "Correct" : "Not quite"}</h2>
      {q.type === "match" ? (
        <>
          {answered.ok && <p>All matched with no misses.</p>}
          {(answered.misses ?? []).map(([t, d], i) => (
            <p key={i}>You paired <b>{q.pairs[t].term}</b> with "{q.pairs[d].definition}", which is <b>{q.pairs[d].term}</b>. {q.pairs[t].term} means "{q.pairs[t].definition}".</p>
          ))}
        </>
      ) : (
        <>
          {!answered.ok && <p><b>Your answer, {bare(q.choices[answered.a].text)}:</b> {q.choices[answered.a].why}</p>}
          <p>{!answered.ok && <b>Right answer, {bare(right.text)}: </b>}{right.why}</p>
        </>
      )}
      <p className="remember">{q.intuition}</p>
      <div className="meta">
        {source && <a href={source.url} target="_blank" rel="noreferrer">Source: {source.title}</a>}
        {children}
      </div>
    </section>
  );
}
