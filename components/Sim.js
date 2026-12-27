"use client";
// "Play it 100 times": one dot per series. At rest they show the model's chance, say 54 teal and 46 rose. Each
// run draws 100 scorelines from the model's own probabilities and drops the dots into them, so a 54% favourite
// visibly loses a lot, and the average of your runs creeps back to 54. That's what the percentage means.
import { useEffect, useRef, useState } from "react";
import { Dices } from "lucide-react";
import { dropDots } from "@/lib/sim";
import { pct } from "./ui";
import { reducedMotion } from "./widgets";

// The chance as a 10 × 10 block, team 1's dots first.
const atRest = (ahead) => Array.from({ length: 100 }, (_, i) => ({ x: 15 + (i % 10) * 7, y: 65 - Math.floor(i / 10) * 7, k: 1, side: i < ahead ? 1 : 2 }));

// scores: [{ score: "2-1", prob }] with team 1's maps first; t1, t2: { tag }
export default function Sim({ p, scores, t1, t2 }) {
  const ahead = Math.round(p * 100);
  const [run, setRun] = useState(null); // { dots, cols, wins } once you've played
  const [wins, setWins] = useState([]); // team 1's wins in every run so far
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const play = () => {
    const next = dropDots(scores);
    const land = () => {
      setRun(next);
      setWins((all) => [...all, next.wins]);
    };
    if (reducedMotion()) return land();
    // Up to the top first, then down into the scorelines.
    setRun({ ...next, cols: [], dots: next.dots.map((d) => ({ ...d, x: 18 + Math.random() * 60, y: 58 + Math.random() * 12, k: 0.8 })) });
    timer.current = setTimeout(land, 420);
  };

  const fav = p >= 0.5 ? 1 : 2;
  const tag = (side) => (side === 1 ? t1.tag : t2.tag);
  const favWins = run && (fav === 1 ? run.wins : 100 - run.wins);
  const model = fav === 1 ? ahead : 100 - ahead;
  const average = wins.reduce((a, b) => a + b, 0) / (wins.length || 1);
  const landed = run?.cols.length > 0;
  return (
    <div className="sim">
      <div className="sim-read" aria-live="polite">
        <b className={(landed ? run.wins >= 50 : fav === 1) ? "t1 big" : "t2 big"}>{landed ? `${run.wins}–${100 - run.wins}` : pct(Math.max(p, 1 - p))}</b>
        <span className="small muted">
          {landed ? `${tag(fav)} won ${favWins} of 100. The model says ${model}.` : model < 53 ? "Close to a coin flip" : `${tag(fav)} to win`}
        </span>
      </div>
      <div
        className="sim-stage"
        role="img"
        aria-label={landed ? run.cols.map((c) => `${tag(c.side)} ${c.label}: ${c.n}`).join(", ") : `${ahead} dots for ${t1.tag}, ${100 - ahead} for ${t2.tag}`}
      >
        <div>
          {(run?.dots ?? atRest(ahead)).map((d, i) => (
            <i key={i} data-side={d.side} style={{ "--x": d.x, "--y": d.y, "--k": d.k, "--n": landed ? i : 0 }} />
          ))}
          {run?.cols.map((c) => (
            <small key={c.side + c.label} className="col" style={{ left: `${c.x}cqw` }}>
              <b>{c.n}</b> {c.label}
            </small>
          ))}
          {landed &&
            [1, 2].map((side) => (
              <small key={side} className={`t${side}`} style={{ left: `${side * 50 - 25}cqw` }}>
                {tag(side)} wins
              </small>
            ))}
        </div>
      </div>
      <button type="button" className="btn primary" onClick={play}>
        <Dices size={17} /> {wins.length ? "Play another 100" : "Play it 100 times"}
      </button>
      <span className="tiny muted">
        {wins.length > 1
          ? `${wins.length} runs, ${wins.length * 100} series: ${tag(fav)} ${(fav === 1 ? average : 100 - average).toFixed(1)}%`
          : "One dot is one series in a hundred."}
      </span>
    </div>
  );
}
