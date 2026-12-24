import React from "react";

const W = 320, H = 180, L = 36, R = 12, T = 20, B = 24;

// Keep a value label clear of the line: below a low, above a high, beside a slope.
function place(values, i, px, py) {
  const v = values[i], prev = values[i - 1] ?? v, next = values[i + 1] ?? v;
  if (prev >= v && next >= v) return { x: px, y: py + 19, textAnchor: "middle" };
  if (prev <= v && next <= v) return { x: px, y: py - 9, textAnchor: "middle" };
  return { x: px + (next > v ? -8 : 8), y: py - 5, textAnchor: next > v ? "end" : "start" };
}

// Chances as labelled bars, one per possible value.
function Bars({ chart }) {
  const [{ name, values }] = chart.series;
  const base = H - 24, top = Math.max(...values), slot = (W - 16) / values.length;
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={chart.alt}>
        <line x1="8" x2={W - 8} y1={base} y2={base} className="grid" />
        {values.map((v, i) => {
          const h = ((base - T - 4) * v) / top, mid = 8 + slot * (i + 0.5);
          return (
            <g key={i}>
              <rect x={mid - slot * 0.35} width={slot * 0.7} y={base - h} height={h} rx="3" className="column" />
              <text className="value" x={mid} y={base - h - 6} textAnchor="middle">{v}%</text>
              <text className="value" x={mid} y={H - 7} textAnchor="middle">{chart.labels[i]}</text>
            </g>
          );
        })}
      </svg>
      <figcaption>{name}</figcaption>
    </figure>
  );
}

export default function Chart({ chart }) {
  return chart.kind === "bars" ? <Bars chart={chart} /> : <Lines chart={chart} />;
}

// Small line chart. Series differ by dash as well as color; a single series
// gets its values printed so the question can be answered by reading it.
function Lines({ chart }) {
  const all = chart.series.flatMap((s) => s.values);
  const lo = Math.floor(Math.min(...all) / 10) * 10, hi = Math.ceil(Math.max(...all) / 10) * 10;
  const x = (i, n) => L + 8 + (i * (W - L - R - 16)) / (n - 1);
  const y = (v) => T + ((hi - v) * (H - T - B)) / (hi - lo);
  const step = hi - lo > 40 ? 20 : 10;
  const ticks = [];
  for (let v = lo; v <= hi; v += step) ticks.push(v);
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={chart.alt}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid" />
            <text x={L - 6} y={y(v) + 4} textAnchor="end">${v}</text>
          </g>
        ))}
        {chart.series.map((s, k) => (
          <g key={s.name} className={`series s${k}`}>
            <polyline points={s.values.map((v, i) => `${x(i, s.values.length)},${y(v)}`).join(" ")} />
            {chart.series.length === 1 && s.values.map((v, i) => (
              <g key={i}>
                <circle cx={x(i, s.values.length)} cy={y(v)} r="4" />
                <text className="value" {...place(s.values, i, x(i, s.values.length), y(v))}>${v}</text>
              </g>
            ))}
          </g>
        ))}
      </svg>
      <figcaption>
        {chart.series.map((s, k) => (
          <span key={s.name} className={`series s${k}`}>
            <svg viewBox="0 0 24 8" aria-hidden="true"><polyline points="0,4 24,4" /></svg>{s.name}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
