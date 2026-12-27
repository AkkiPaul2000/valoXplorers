"use client";
// Play the veto yourself: press a map to ban or pick it and the win chance answers straight away. The steps
// nobody has played yet are the model's guess (lib/veto.js), so the number always covers a whole series.
import { useEffect, useRef, useState } from "react";
import { RotateCcw, Undo2, WandSparkles } from "lucide-react";
import { seriesChance, sigmoid, vetoWorth } from "@/lib/model";
import { wholes } from "@/lib/sim";
import { finishVeto } from "@/lib/veto";
import { MapArt, pct } from "./ui";
import { reducedMotion } from "./widgets";

const sideColor = (team) => (team === 1 ? "var(--t1)" : team === 2 ? "var(--t2)" : "var(--yellow)");

// Series chances for a full veto: picks in order, then the decider. A pool too small to fill the series plays the
// rest at the base rate.
function outcome(steps, edgeOf, base, bo) {
  const qs = steps
    .filter((s) => s.action !== "ban")
    .slice(0, bo)
    .map((s) => sigmoid(base + edgeOf(s.map)));
  while (qs.length < bo) qs.push(sigmoid(base));
  return seriesChance(qs, bo);
}

// known: the teams' real veto was announced, so modelSteps is that one instead of the model's prediction.
export default function VetoLab({ t1, t2, bo, base, pool, modelSteps, known, art }) {
  const [steps, setSteps] = useState([]);
  const [auto, setAuto] = useState(false); // the script is being played
  const timers = useRef([]);
  const stop = () => {
    timers.current.forEach(clearTimeout);
    setAuto(false);
  };
  useEffect(() => stop, []);

  const edgeOf = (map) => pool.find((m) => m.map === map)?.edge ?? 0;
  const script = modelSteps.filter((s) => s.action !== "decider").map((s, k) => ({ ...s, team: s.team || (k % 2 ? 2 : 1) }));
  const after = (n) => {
    const full = finishVeto(
      steps.slice(0, n),
      script,
      pool.map((m) => m.map),
      (map, team) =>
        vetoWorth(
          pool.find((m) => m.map === map),
          team,
        ),
    );
    return { full, ...outcome(full, edgeOf, base, bo) };
  };
  const i = steps.length;
  const history = Array.from({ length: i + 1 }, (_, n) => after(n).win); // the chance after each step so far
  const { full, win, scores } = after(i);
  const model = outcome(modelSteps, edgeOf, base, bo).win;
  const done = i === script.length;
  const turn = script[i];
  const played = full.filter((s, k) => s.action !== "ban" && (k < i || done)).map((s) => s.map);
  const lines = Object.entries(scores)
    .map(([score, prob]) => ({ maps: score.split("-").map(Number), prob }))
    .sort((a, b) => b.maps[0] - b.maps[1] - (a.maps[0] - a.maps[1]));
  const hundred = wholes(lines.map((l) => l.prob));

  const tag = (side) => (side === 1 ? t1.tag : t2.tag);
  const name = (side) => (side === 1 ? t1.name : t2.name);
  const veto = known ? "announced veto" : "model's veto";
  // Points between two chances as they're printed, named after the team they help: "+1.3 LOUD".
  const toward = (to, from) => {
    const tenths = Math.round(to * 1000) - Math.round(from * 1000);
    return tenths ? { side: tenths > 0 ? 1 : 2, points: (Math.abs(tenths) / 10).toFixed(1) } : null;
  };
  const moved = toward(win, model);
  const last = i > 0 && toward(history[i], history[i - 1]);

  const press = (map) => {
    stop();
    if (!done && !steps.some((s) => s.map === map)) setSteps([...steps, { team: turn.team, action: turn.action, map }]);
  };
  const replay = () => {
    stop();
    if (reducedMotion()) return setSteps(script);
    setSteps([]);
    setAuto(true);
    timers.current = script.map((_, k) =>
      setTimeout(
        () => {
          setSteps(script.slice(0, k + 1));
          setAuto(k + 1 < script.length);
        },
        300 * (k + 1),
      ),
    );
  };
  // For screen readers: the last step and where it leaves the series, once a veto that plays itself is through.
  const said =
    i > 0 &&
    !auto &&
    `${name(steps[i - 1].team)} ${steps[i - 1].action}s ${steps[i - 1].map}. ${done ? `They play ${played.join(", ")}.` : `Next, ${name(turn.team)} ${turn.action}s a map.`} ${t1.name} ${pct(win, 1)} to win.`;

  return (
    <div className="lab">
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
      <div className="lab-board">
        <div className="lab-turn" data-done={done ? "" : undefined} style={{ "--c": sideColor(done ? 0 : turn.team) }}>
          <span>{done ? "Veto done, they play" : `Step ${i + 1} of ${script.length}`}</span>
          <b>{done ? played.join(", ") : `${name(turn.team)} ${turn.action}s a map`}</b>
        </div>
        <div className="floor lab-chance" style={{ "--p": win * 100, "--m": model * 100 }}>
          {[1, 2].map((s) => (
            <div key={s}>
              <span className={`t${s} strong ellipsis`}>{name(s)}</span>
              <b className={`t${s} big`}>{pct(s === 1 ? win : 1 - win, 1)}</b>
            </div>
          ))}
          <p>
            <i /> The {veto}: {t1.tag} {pct(model, 1)}.{" "}
            {moved ? (
              <b className={`t${moved.side}`}>
                {i ? "Yours" : "The model's own"} is {moved.points} pts better for {tag(moved.side)}.
              </b>
            ) : (
              i > 0 && "Yours comes out the same."
            )}
          </p>
          {last && (
            <span key={i} className="lab-delta" style={{ "--c": sideColor(last.side) }}>
              +{last.points} {tag(last.side)}
            </span>
          )}
        </div>
      </div>

      <div className="lab-bar">
        <ol className="lab-order" aria-label="Veto order">
          {full.map((s, k) => {
            const by = k < i && toward(history[k + 1], history[k]);
            const state = k < i || done ? "done" : k === i ? "now" : "next";
            return (
              <li key={k} data-state={state} data-action={s.action} style={{ "--c": sideColor(s.team) }}>
                <span>{s.team ? `${tag(s.team)} ${s.action}` : "Decider"}</span>
                <b>{state === "done" ? s.map : `${s.map}?`}</b>
                <small className={by ? `t${by.side}` : undefined}>
                  {k < i ? (by ? `+${by.points} ${tag(by.side)}` : "±0") : state === "now" ? "model's guess" : state === "done" ? "plays last" : ""}
                </small>
              </li>
            );
          })}
        </ol>
        <div className="row wrapflex">
          <button type="button" className="btn" onClick={() => (stop(), setSteps(steps.slice(0, -1)))} disabled={!i}>
            <Undo2 size={16} /> Undo
          </button>
          <button type="button" className="btn" onClick={() => (stop(), setSteps([]))} disabled={!i}>
            <RotateCcw size={16} /> Reset
          </button>
          <button type="button" className="btn primary" onClick={replay}>
            <WandSparkles size={16} /> {known ? "Announced veto" : "Model's veto"}
          </button>
        </div>
      </div>

      <div className="lab-tiles">
        {pool.map((m) => {
          const p = sigmoid(base + m.edge);
          const s = full.find((x, k) => x.map === m.map && (k < i || done));
          const order = played.indexOf(m.map);
          const edge = Math.round((sigmoid(m.edge) - 0.5) * 100);
          const label = !s ? turn?.action : s.action === "decider" ? "Decider" : `${tag(s.team)} ${s.action}`;
          return (
            <button
              key={m.map}
              type="button"
              className="lab-tile"
              data-state={s?.action ?? "open"}
              aria-disabled={!!s || done}
              aria-label={`${s ? `${m.map}: ${label}` : `${turn.action} ${m.map}`}. ${t1.tag} ${pct(p)}, ${t2.tag} ${pct(1 - p)}`}
              style={{ "--p": p * 100, "--c": sideColor(s ? s.team : turn.team) }}
              onClick={() => press(m.map)}
            >
              <MapArt src={art[m.map]} alt="" />
              <span className="lab-stamp">
                {order >= 0 && `Map ${order + 1} · `}
                {label}
              </span>
              <b className="lab-map">{m.map}</b>
              <span className={`lab-p t${p >= 0.5 ? 1 : 2} big`}>
                {pct(Math.max(p, 1 - p))} <small>{tag(p >= 0.5 ? 1 : 2)}</small>
              </span>
              <span className="lab-rec">
                {[m.r1, m.r2].map((r, k) => (
                  <span key={k}>
                    {tag(k + 1)} <b>{r ? `${r.w}–${r.l}` : "0–0"}</b>
                  </span>
                ))}
                <span>
                  edge <b>{edge ? `+${Math.abs(edge)} ${tag(edge > 0 ? 1 : 2)}` : "even"}</b>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="lab-scores" role="group" aria-label="Scorelines">
        <h4>
          Scorelines <span className="muted">One dot is one series in a hundred</span>
        </h4>
        {lines.map(({ maps: [x, y] }, k) => (
          <div key={`${x}${y}`} data-side={x > y ? 1 : 2} style={{ "--n": hundred[k], "--most": Math.max(...hundred) }}>
            <b className={x > y ? "t1" : "t2"}>{x > y ? `${t1.tag} ${x}–${y}` : `${t2.tag} ${y}–${x}`}</b>
            <i />
            <b>{hundred[k]}%</b>
          </div>
        ))}
      </div>
    </div>
  );
}
