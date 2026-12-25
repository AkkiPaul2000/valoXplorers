"use client";
// The evidence on the model page: its hit rate as a hundred dots you can draw again, and what it promised against
// what happened.
import { useEffect, useRef, useState } from "react";
import { Dices, Ruler } from "lucide-react";
import { ticks } from "@/lib/dots";
import { gather, likely, playHundred, verdict } from "@/lib/grade";
import { CardHead, pct } from "./ui";
import { reducedMotion } from "./widgets";

const count = (hits) => hits.filter(Boolean).length;
const measured = (rate) => Array.from({ length: 100 }, (_, i) => i < Math.round(rate * 100));

// sides: [{ name, who, rate, note }]; the last one is the coin the others are up against.
export function Trials({ title, sides }) {
  const [draw, setDraw] = useState(null); // { hits: a hundred matches per side, landed }
  const [past, setPast] = useState([]); // right calls per side, one entry per simulated hundred
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const play = () => {
    const hits = sides.map((s) => playHundred(s.rate));
    const land = () => {
      setDraw({ hits, landed: true });
      setPast((all) => [...all, hits.map(count)]);
    };
    clearTimeout(timer.current);
    if (reducedMotion()) return land();
    // In the order they were played first, then the right calls gather so you can see how many there are.
    setDraw({ hits, landed: false });
    timer.current = setTimeout(land, 1000);
  };
  const reset = () => {
    clearTimeout(timer.current);
    setDraw(null);
    setPast([]);
  };

  const coin = sides.length - 1;
  const waiting = draw && !draw.landed;
  const beaten = (i) => past.filter((hundred) => hundred[i] > hundred[coin]).length;
  const against = (n, other) => (n > other ? `beat the coin by ${n - other}` : n < other ? `lost to the coin by ${other - n}` : "level with the coin");
  return (
    <section className="card trials">
      <h2>{title}</h2>
      <div className="trials-row">
        {sides.map((s, i) => {
          const hits = draw?.hits[i] ?? measured(s.rate);
          const seats = waiting ? hits.map((_, k) => k) : gather(hits);
          return (
            <div key={s.name} className="trial" data-coin={i === coin ? "" : undefined}>
              <div className="trial-dots" role="img" aria-label={`${s.name}: ${count(hits)} of 100 called right`}>
                {hits.map((hit, k) => (
                  <i key={k} data-on={hit ? "" : undefined} style={{ "--x": seats[k] % 10, "--y": Math.floor(seats[k] / 10), "--n": k }} />
                ))}
              </div>
              <div>
                <h3>{s.name}</h3>
                <p className="trial-n" data-wait={waiting ? "" : undefined}>
                  <b className="display">{count(hits)}</b>{" "}
                  <span className="small strong">{!draw ? "right in 100" : i === coin ? "right this time" : against(count(hits), count(draw.hits[coin]))}</span>
                </p>
                <p className="tiny muted" data-name={s.name}>
                  {s.note}
                </p>
              </div>
            </div>
          );
        })}
      </div>
      <div className="row wrapflex trials-foot">
        <button type="button" className="btn primary" onClick={play}>
          <Dices size={17} /> {past.length ? "Draw another hundred" : "Draw a new hundred"}
        </button>
        {draw && (
          <button type="button" className="btn" onClick={reset}>
            Back to the real rates
          </button>
        )}
        <p className="small muted" aria-live="polite">
          {past.length
            ? `${past.length} simulated ${past.length > 1 ? "hundreds" : "hundred"} so far: ${sides
                .slice(0, coin)
                .map((s, i) => `${s.who} ${i ? "in" : "beat the coin in"} ${beaten(i)}`)
                .join(", ")}.`
            : "Luck moves every hundred. Draw new ones at these rates and see how often a coin keeps up."}
        </p>
      </div>
    </section>
  );
}

const FEW = 100; // matches; a bucket with fewer is drawn hollow

// What the model said against what happened, one dot per bucket: on the dashed line it kept its word.
// buckets: [{ lo, hi, n, predicted, actual }], all 0–1
export function Reliability({ buckets }) {
  const [view, setView] = useState("chart");
  const [on, setOn] = useState(null); // the bucket being read
  const rows = buckets.map((b) => ({ ...b, name: `${pct(b.lo)}–${pct(b.hi)}`, range: likely(b.actual, b.n), verdict: verdict(b) }));
  const from = Math.min(50, ...rows.map((r) => Math.floor(r.range[0] * 10) * 10));
  const at = (p) => ((p * 100 - from) / (100 - from)) * 100;
  const marks = ticks(from, 100, 6);
  const most = Math.max(...rows.map((r) => r.n));
  const off = rows.filter((r) => r.verdict !== "in line");
  const span = (r) => `${pct(r.range[0])} to ${pct(r.range[1])}`;
  return (
    <section className="card reveal" id="calibration">
      <CardHead icon={<Ruler size={18} />} color="var(--orange)" title="Does 70% really mean 70%?">
        <div className="seg" role="group" aria-label="Show as">
          {["chart", "table"].map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
              {v === "chart" ? "Chart" : "Table"}
            </button>
          ))}
        </div>
      </CardHead>
      <div className="reliab">
        {view === "chart" ? (
          <div className="reliab-plot">
            <div className="reliab-plane">
              {marks.map((v) => (
                <i key={v} className="gx" style={{ left: `${at(v / 100)}%` }}>
                  {v}%
                </i>
              ))}
              {marks.map((v) => (
                <i key={v} className="gy" style={{ bottom: `${at(v / 100)}%` }}>
                  {v}%
                </i>
              ))}
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0 100L100 0" />
              </svg>
              <span className="perfect">Perfect</span>
              <small>won more than it said</small>
              <small>won less than it said</small>
              {rows.map((r) => (
                <i
                  key={r.lo}
                  className="luck"
                  style={{ left: `${at(r.predicted)}%`, bottom: `${at(r.range[0])}%`, height: `${at(r.range[1]) - at(r.range[0])}%` }}
                />
              ))}
              {rows.map((r, i) => (
                <button
                  key={r.lo}
                  type="button"
                  className="bucket"
                  data-few={r.n < FEW ? "" : undefined}
                  data-on={on === i ? "" : undefined}
                  style={{ left: `${at(r.predicted)}%`, bottom: `${at(r.actual)}%`, "--d": (9.4 * Math.sqrt(r.n / most)).toFixed(2) }}
                  onPointerEnter={() => setOn(i)}
                  onPointerLeave={(e) => e.pointerType === "mouse" && setOn(null)}
                  onFocus={() => setOn(i)}
                  onBlur={() => setOn(null)}
                  onClick={() => setOn(i)}
                  aria-label={`Favourites given ${r.name}: it said ${pct(r.predicted)}, they won ${pct(r.actual)} of ${r.n} matches. Verdict: ${r.verdict}`}
                />
              ))}
              {on != null && (
                <div
                  className="chart-tip"
                  style={{ left: `clamp(84px, ${at(rows[on].predicted)}%, 100% - 84px)`, bottom: `calc(${at(rows[on].actual)}% + 30px)` }}
                >
                  <b className="display">{pct(rows[on].actual)}</b> won
                  <br />
                  <b>{pct(rows[on].predicted)}</b> is what it said
                  <br />
                  <span className="muted">
                    {rows[on].n < FEW ? "Only " : ""}
                    {rows[on].n} matches, so really somewhere from {span(rows[on])}
                  </span>
                </div>
              )}
            </div>
            <p className="tiny muted strong">How sure it was of the favourite</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Favourites</th>
                  <th className="num">It said</th>
                  <th className="num">They won</th>
                  <th className="num">Matches</th>
                  <th className="num">Likely range</th>
                  <th>Verdict</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.lo}>
                    <td className="strong">{r.name}</td>
                    <td className="num">{pct(r.predicted)}</td>
                    <td className="num strong">{pct(r.actual)}</td>
                    <td className="num">{r.n}</td>
                    <td className="num muted">{span(r)}</td>
                    <td className={r.verdict === "in line" ? "muted" : "strong"}>{r.verdict}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="stack small">
          <p className="reliab-say">
            {off.length ? (
              off.map((r) => (
                <span key={r.lo}>
                  <b>
                    {r.verdict === "too sure" ? "Too sure" : "Too cautious"} about {r.name} favourites:
                  </b>{" "}
                  it said {pct(r.predicted)}, and they won {pct(r.actual)}.{" "}
                </span>
              ))
            ) : (
              <b>Yes: in every group, favourites won about as often as it said.</b>
            )}
            {off.length > 0 && off.length < rows.length && `Elsewhere favourites won about as often as it said.`}
          </p>
          <p className="muted">
            This is called calibration. Matches are grouped by how sure the model was: one dot per group, bigger with more matches. The bar through a dot is the
            range luck allows, so a long bar means we can&apos;t be sure yet.
          </p>
        </div>
      </div>
    </section>
  );
}
