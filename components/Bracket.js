"use client";
// The bracket in one grid: upper rounds on top, lower rounds under them, the trophy over the grand final. Three ways
// to see it: as it stands, with your own picks (kept in this browser), or "Roll the rest", one simulated future at a
// time. Point at a team, focus it, or tap it in the title odds, and its path lights up.
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "./widgets";
import { ArrowLeft, Check, CornerRightDown, Crown, Dices, RotateCcw, Share2, WandSparkles, X } from "lucide-react";
import { feedLabel, resolve, shortRound } from "@/lib/bracket";
import { coreProb, eloLogit } from "@/lib/model";
import { rollBracket } from "@/lib/roll";
import { Orb, pct } from "./ui";
import { LocalTime, burst, reducedMotion } from "./widgets";

const ROWS = 8; // teams with a row of their own in the title odds; long shots and teams already out become chips
const classes = (...names) => names.filter(Boolean).join(" ");
const share = (p) => (p > 0 && p < 0.005 ? "<1%" : pct(p));

// Every round as a grid column. The lower bracket lines up from the right, so its final sits under the grand final it
// feeds. Big rounds that are over fold away until asked for.
function columns(graph, all) {
  const sections = graph.sections.map((sec) => {
    const from = all ? 0 : sec.cols.findIndex((c) => c.keys.length <= 8 || c.keys.some((k) => graph.nodes[k].winner == null));
    return { ...sec, from, cols: sec.cols.slice(from) };
  });
  const n = Math.max(...sections.map((s) => s.cols.length));
  const cols = sections.flatMap(({ side, cols }, row) =>
    cols.map((c, i) => {
      const final = c.keys[0] === graph.final;
      const at = side === "lower" ? n - cols.length + i + 1 : final ? n : i + 1;
      return { ...c, row, at, final, skip: final ? at - i - 1 : 0, prev: cols[i - 1]?.keys ?? [], next: cols[i + 1]?.keys ?? [] };
    }),
  );
  return { n, cols, folded: Math.max(...sections.map((s) => s.from)) };
}

// n: its number in a round with several, the one feedLabel() uses ("Winner of USF #2").
function Match({ graph, k, n, res, drops, prob, picking, mine, sim, step, lit, point, onPick }) {
  const node = graph.nodes[k];
  const live = !sim && !res.decided && node.score.some((s) => s != null);
  const open = !res.decided && !live && res.teams.every(Boolean);
  const p = open && prob ? prob(res.teams[0].key, res.teams[1].key, k) : null;
  const rolling = sim?.wave[k] === step + 1;
  const upset = p != null && (res.winner === res.teams[0].key ? p : 1 - p) < 0.5;
  const rows = res.teams.map((t, s) => {
    const won = res.winner != null && t?.key === res.winner;
    const lost = res.winner != null && t && !won;
    const gone = lost && sim?.out[t.key] === k;
    const chance = p == null ? null : s ? 1 - p : p;
    const props = {
      className: classes("bt", won && (res.decided ? "won" : "called"), lost && "lost", gone && "gone", lit.includes(t?.key) && "lit"),
      style: chance == null ? undefined : { "--at": `${chance * 100}%` },
      ...(t && point(t.key)),
    };
    const body = (
      <>
        {t ? <Orb src={t.logo} size={22} name={t.name} /> : <span className="bt-slot" />}
        <span className="ellipsis" title={t?.name}>
          {t?.name ?? feedLabel(graph, res.feeds[s])}
        </span>
        {lost && drops && <CornerRightDown size={14} aria-label={`Drops to ${drops}`} />}
        <b>{res.decided || live ? (node.score[s] ?? "") : chance != null ? pct(chance) : ""}</b>
      </>
    );
    return picking && open ? (
      <button {...props} key={s} type="button" aria-pressed={won} onClick={(e) => onPick(e, t.key)}>
        {body}
      </button>
    ) : (
      <div {...props} key={s}>
        {body}
      </div>
    );
  });
  const head = (
    <div className="bm-head">
      <span>
        {shortRound(node.label)}
        {n && ` #${n}`}
      </span>
      {picking && res.decided && mine ? (
        <b className={mine === res.winner ? "win" : "loss"}>
          {mine === res.winner ? <Check size={13} /> : <X size={13} />} {mine === res.winner ? "Called it" : "Missed"}
        </b>
      ) : res.decided ? (
        <b>Final</b>
      ) : live ? (
        <b className="loss">
          <span className="live-dot" /> Live
        </b>
      ) : sim && (res.winner || rolling) ? (
        <b className="ink" style={{ "--c": "var(--accent)" }}>
          <Dices size={13} /> {rolling ? "Rolling" : upset ? "Rolled, an upset" : "Rolled"}
        </b>
      ) : (
        node.time && <LocalTime ts={node.time} short />
      )}
    </div>
  );
  const cls = classes(
    "bm",
    live && "is-live",
    open && !res.winner && "open",
    !res.decided && res.winner && "mine",
    rolling && "rolling",
    res.teams.some((t) => lit.includes(t?.key)) && "lit",
  );
  return !picking && /^\d+$/.test(k) ? (
    <Link href={`/match/${k}`} prefetch={false} className={cls} {...point(...res.teams.map((t) => t?.key))} onPointerEnter={undefined}>
      {head}
      {rows}
    </Link>
  ) : (
    <div className={cls}>
      {head}
      {rows}
    </div>
  );
}

// One dot is one tournament in a hundred: filled when the team wins it, a ring when it loses the final.
function Hundred({ title, final }) {
  return (
    <span className="hundred" aria-hidden="true">
      {Array.from({ length: Math.round(final * 100) }, (_, i) => (
        <i key={i} data-ring={i < Math.round(title * 100) ? undefined : ""} />
      ))}
    </span>
  );
}

// One dot is one roll, newest first, big when the team won it. The bar below is its share of the rolls, the mark on
// it the model's odds: a dozen rolls miss it by a lot, a few hundred settle on it.
function Tally({ team, champions, won }) {
  return (
    <span className="odds-tally" aria-hidden="true" style={{ "--share": won / (champions.length || 1), "--odds": `${team.title * 100}%` }}>
      <span className="seq">
        {champions.slice(0, 50).map((c, i) => (
          <i key={champions.length - i} data-won={c === team.key ? "" : undefined} />
        ))}
      </span>
      <span className="drift" />
    </span>
  );
}

// stage: the stage the bracket decides, when that isn't the title.
export default function Bracket({ eventId, eventName, stage, graph, ratings, ranked = {}, core, prices = {}, odds = {}, out = [], mode: start = "live" }) {
  const key = `valoxplorers-bracket-${eventId}`;
  const anchor = `roll-${eventId}`;
  const [mode, setMode] = useState(start); // live, picks or roll
  const [picks, setPicks] = useState({});
  const [future, setFuture] = useState(null); // the roll on show (lib/roll.js)
  const [step, setStep] = useState(0); // rounds of it revealed so far; one past the last crowns the champion
  const [rolls, setRolls] = useState([]); // the champion of every roll, newest first
  const [near, setNear] = useState([]); // teams under the pointer or the keyboard focus
  const [pinned, setPinned] = useState(null); // the team whose path stays lit
  const [all, setAll] = useState(false); // folded rounds shown
  const [copied, setCopied] = useState(false);
  const root = useRef(null);
  const scroller = useRef(null);
  useEffect(() => {
    try {
      setPicks(JSON.parse(localStorage.getItem(key)) ?? {});
    } catch {}
  }, [key]);

  const picking = mode === "picks";
  const sim = mode === "roll" ? future : null;
  const crowned = !!sim && step > sim.waves;
  // No ratings (VLR's rankings unavailable) means no odds: picks still work, the numbers just don't show.
  const prob = core ? (x, y, k) => prices[k]?.[x] ?? coreProb(eloLogit(ratings[x], ratings[y]), core, ranked[x], ranked[y]) : null;
  const r = useMemo(
    () => resolve(graph, picking ? (node) => picks[node.key] : sim ? (node) => (sim.wave[node.key] <= step ? sim.winners[node.key] : null) : undefined),
    [graph, picks, picking, sim, step],
  );

  const save = (next) => {
    setPicks(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  };
  // A pick that stops fitting (you sent that team out earlier) drops off as you edit.
  const choose = (e, matchKey, team) => {
    if (matchKey === graph.final && picks[matchKey] !== team) burst(e, "var(--yellow)", "var(--pink)");
    const next = { ...picks, [matchKey]: team };
    const after = resolve(graph, (node) => next[node.key]);
    save(Object.fromEntries(Object.entries(next).filter(([k, t]) => after[k] && (after[k].decided || after[k].teams.some((x) => x?.key === t)))));
  };
  const modelBracket = () => {
    const m = resolve(graph, (node, [x, y]) => (prob(x.key, y.key, node.key) >= 0.5 ? x.key : y.key));
    save({ ...picks, ...Object.fromEntries(graph.order.filter((k) => !m[k].decided && m[k].winner).map((k) => [k, m[k].winner])) });
  };

  const left = graph.order.filter((k) => !r[k].decided);
  const called = left.filter((k) => r[k].winner).length;
  const graded = graph.order.filter((k) => r[k].decided && picks[k]);
  const right = graded.filter((k) => picks[k] === r[k].winner).length;
  const final = graph.final && r[graph.final];
  const champ = final?.winner && (!sim || crowned) ? final.teams.find((t) => t?.key === final.winner) : null;
  const teams = Object.fromEntries(Object.values(graph.nodes).flatMap((n) => n.teams.filter(Boolean).map((t) => [t.key, t])));
  const board = Object.keys(teams)
    .map((k) => ({ ...teams[k], ...(odds[k] ?? { title: 0, final: 0 }), out: out.includes(k) }))
    .sort((x, y) => x.out - y.out || y.title - x.title || y.final - x.final);
  const alive = board.filter((t) => !t.out);
  const canRoll = left.length > 0 && alive.some((t) => t.title > 0);

  // ---------- Roll the rest ----------

  // Several at once skip the show and leave the last one standing; so does reduced motion.
  const roll = (times = 1) => {
    const futures = Array.from({ length: times }, () => rollBracket(graph, prob));
    setFuture(futures[0]);
    setStep(times > 1 || reducedMotion() ? futures[0].waves + 1 : 0);
    setRolls((before) => [...futures.map((f) => f.champion), ...before]);
    setMode("roll");
  };
  useEffect(() => {
    if (!sim || step > sim.waves) return undefined;
    const timer = setTimeout(() => setStep(step + 1), Math.min(520, 2400 / (sim.waves + 1)));
    return () => clearTimeout(timer);
  }, [sim, step]);
  useEffect(() => {
    if (crowned) root.current.querySelectorAll(".crowned").forEach((el) => burst({ currentTarget: el }, "var(--yellow)", "var(--violet)"));
  }, [crowned, rolls.length]);
  // The favourite's tile at the top of a tournament page links to #roll-<id>.
  useEffect(() => {
    const go = () => location.hash === `#${anchor}` && canRoll && roll();
    addEventListener("hashchange", go);
    return () => removeEventListener("hashchange", go);
  });
  const tally = crowned || !sim ? rolls : rolls.slice(1); // the roll on show counts once its champion is known
  const wins = (t) => tally.filter((c) => c === t.key).length;
  const [fav] = alive;
  const verdict = () => {
    const champion = board.find((t) => t.key === sim.champion);
    const favourite = champion === fav ? "It is the favourite and" : `The favourite, ${fav.name} at ${share(fav.title)},`;
    return `Roll ${tally.length} goes to ${champion.name}, at ${share(champion.title)} by the model. ${favourite} has lost ${tally.length - wins(fav)} of ${tally.length} so far.`;
  };

  // ---------- Layout ----------

  const { n, cols, folded } = useMemo(() => columns(graph, all), [graph, all]);
  const drops = Object.fromEntries(
    graph.order.flatMap((k) => graph.nodes[k].feeds.filter((f) => f?.take === "L").map((f) => [f.match, graph.nodes[k].label.toLowerCase()])),
  );
  const fed = (k, by) => graph.nodes[k].feeds.some((f) => f?.take === "W" && f.match === by);
  const lit = near.length ? near : pinned ? [pinned] : [];
  const through = (k) => r[k].winner != null && lit.includes(r[k].winner); // a lit team wins this and moves on
  const point = (...keys) => ({
    onPointerEnter: () => setNear(keys.filter(Boolean)),
    onPointerLeave: () => setNear([]),
    onFocus: (e) => e.target.matches(":focus-visible") && setNear(keys.filter(Boolean)),
    onBlur: () => setNear([]),
  });
  // On a phone only part of the bracket fits: keep the round that matters in view.
  const now = sim ? (k) => sim.wave[k] === Math.min(step + 1, sim.waves) : (k) => !r[k].winner;
  const at = Math.max(0, ...cols.filter((c) => c.keys.some(now)).map((c) => (sim ? c.at : n - c.at + 1)));
  const round = crowned || !at ? n : sim ? at : n - at + 1;
  useEffect(() => {
    const box = scroller.current;
    box.scrollTo({ left: box.querySelector(`[data-at="${round}"]`).offsetLeft - parseFloat(getComputedStyle(box).paddingLeft) });
  }, [round, sim]);

  const shareBracket = async () => {
    const record = graded.length ? ` (${right}/${graded.length} right so far)` : "";
    try {
      await navigator.clipboard.writeText(
        `My ${eventName} bracket: ${champ?.name ?? "?"} ${stage ? `wins ${stage}` : "lifts the trophy"}${record}. Build yours: ${location.origin}/pickem`,
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const status = (t) => {
    if (sim) {
      if (crowned && sim.champion === t.key) return "Wins this roll";
      const exit = sim.out[t.key];
      return sim.wave[exit] <= step ? `Out: ${graph.nodes[exit].label.toLowerCase()}` : "Still in";
    }
    const next = left.find((k) => graph.nodes[k].teams.some((x) => x?.key === t.key));
    return next ? `Next: ${graph.nodes[next].label.toLowerCase()}` : "";
  };
  const trace = (t) => ({ ...point(t.key), type: "button", "aria-pressed": pinned === t.key, onClick: () => setPinned(pinned === t.key ? null : t.key) });
  const chip = (t, note) => (
    <button key={t.key} {...trace(t)} className="chip">
      {t.name} {note}
    </button>
  );
  const oddsBoard = left.length > 0 && Object.keys(odds).length > 0 && (
    <div className="odds">
      <div className="row between wrapflex">
        <h3>{sim ? "Your rolls against the odds" : stage ? `Odds to win ${stage}` : "Title odds"}</h3>
        {sim ? (
          <span className="tiny muted">One dot is one roll, newest first. The bar is a team&apos;s share of them, the mark is the model&apos;s odds.</span>
        ) : (
          <span className="tiny muted odds-key">
            4,000 simulated {stage ? "brackets" : "tournaments"}. One dot is one in a hundred
            <span>
              <i /> wins it
            </span>
            <span>
              <i data-ring="" /> loses the final
            </span>
          </span>
        )}
      </div>
      {alive.slice(0, ROWS).map((t, i) => {
        const won = wins(t);
        const champion = crowned && sim.champion === t.key;
        return (
          <button
            key={t.key}
            {...trace(t)}
            className={classes("odds-row", champion && "crowned", sim && sim.wave[sim.out[t.key]] <= step && "gone", lit.includes(t.key) && "lit")}
            aria-label={
              sim
                ? `${t.name}: won ${won} of ${tally.length} rolls, ${share(t.title)} by the model. ${status(t)}`
                : `${t.name}: ${share(t.title)} to win ${stage ?? "the title"}, ${share(t.final)} to reach the final. ${status(t)}`
            }
          >
            <span className="odds-rank">{champion ? <Crown size={18} /> : i + 1}</span>
            <Orb src={t.logo} size={32} name={t.name} />
            <span className="odds-name">
              <b className="ellipsis">{t.name}</b>
              <small>{status(t)}</small>
            </span>
            {sim ? <Tally team={t} champions={tally} won={won} /> : <Hundred title={t.title} final={t.final} />}
            <small>
              {sim ? (
                <>
                  <span>{tally.length > 0 && `${won} of ${tally.length}`}</span>
                  <span>model {share(t.title)}</span>
                </>
              ) : (
                `${share(t.final)} final`
              )}
            </small>
            <b className="display">{sim ? (tally.length ? pct(won / tally.length) : "–") : share(t.title)}</b>
          </button>
        );
      })}
      {alive.length > ROWS && (
        <div className="odds-rest">
          <span>Long shots</span>
          {alive.slice(ROWS).map((t) => chip(t, sim ? `${wins(t)} won` : share(t.title)))}
        </div>
      )}
      {alive.length < board.length && (
        <div className="odds-rest">
          <span>Out</span>
          {board.filter((t) => t.out).map((t) => chip(t))}
        </div>
      )}
    </div>
  );

  return (
    <div className="bk stack" id={anchor} ref={root} data-mode={mode} data-lit={lit.length ? "" : undefined}>
      <div className="row between wrapflex">
        <div className="seg" role="group" aria-label="Bracket view">
          <button type="button" aria-pressed={mode === "live"} onClick={() => setMode("live")}>
            {left.length ? (
              <span>
                Live<span className="bk-long"> bracket</span>
              </span>
            ) : (
              "Results"
            )}
          </button>
          <button type="button" aria-pressed={picking} onClick={() => setMode("picks")}>
            My picks {picking && called > 0 && <small>{called}</small>}
          </button>
          {canRoll && (
            <button type="button" aria-pressed={mode === "roll"} onClick={() => roll()}>
              <Dices size={16} /> Roll the rest
            </button>
          )}
        </div>
        {picking && (
          <div className="row wrapflex">
            <span className="small muted">
              {called}/{left.length} called{graded.length > 0 && ` · ${right}/${graded.length} right`}
            </span>
            {prob && (
              <button type="button" className="btn" onClick={modelBracket}>
                <WandSparkles size={16} /> Model&apos;s bracket
              </button>
            )}
            <button type="button" className="btn" onClick={() => save({})} disabled={!Object.keys(picks).length}>
              <RotateCcw size={16} /> Reset
            </button>
            <button type="button" className="btn primary" onClick={shareBracket}>
              <Share2 size={16} /> {copied ? "Copied!" : "Share"}
            </button>
          </div>
        )}
      </div>
      {sim ? (
        <div className="roll">
          <div>
            <b className="display">Simulated, not a result</b>
            <p className="small" aria-live="polite">
              {crowned ? verdict() : "Rolling: every match left goes to a coin weighted by the model's odds."}
            </p>
          </div>
          <div className="row wrapflex">
            <button type="button" className="btn primary" onClick={() => roll()}>
              <Dices size={16} /> Roll again
            </button>
            <button type="button" className="btn" onClick={() => roll(100)}>
              Roll 100 more
            </button>
            <button type="button" className="btn" onClick={() => setMode("live")}>
              <ArrowLeft size={16} /> Live bracket
            </button>
          </div>
        </div>
      ) : (
        <p className="small muted">
          {picking
            ? "Tap the team you think wins each match. Winners move right, upper-bracket losers drop to the lower bracket, and the model's odds sit next to every name."
            : left.length
              ? "Point at a team, or tap it in the odds, to trace its path. Percentages are the model's odds for matches still to play."
              : "Every match is played. Point at a team, or tap its name here, to trace its run."}
        </p>
      )}

      {!picking && oddsBoard}
      {!left.length && (
        <div className="odds-rest">
          {board.filter((t) => cols.some((c) => c.keys.length <= 8 && c.keys.some((k) => r[k].teams.some((x) => x?.key === t.key)))).map((t) => chip(t))}
        </div>
      )}
      {folded > 0 && (
        <button type="button" className="btn" style={{ justifySelf: "start" }} onClick={() => setAll(true)}>
          Show {folded === 1 ? "the first round" : `the first ${folded} rounds`}
        </button>
      )}
      <div className="bk-scroll" ref={scroller}>
        <div className="bk-grid" style={{ "--cols": n }}>
          {cols.map((col) => (
            <Fragment key={col.row + col.label}>
              <span
                className={classes("bk-label", col.row > 0 && col.at === n && "rise", through(col.keys[0]) && "lit")}
                data-at={col.at}
                style={{ gridArea: `${2 * col.row + 1} / ${col.at}` }}
              >
                {col.label[0] + col.label.slice(1).toLowerCase()}
              </span>
              <div
                className={classes(
                  "bk-col",
                  col.final && "last",
                  col.final && graph.sections.length > 1 && "fed",
                  col.final && graph.nodes[graph.final].feeds.some((f) => f && !col.prev.includes(f.match) && through(f.match)) && "lit",
                )}
                style={{ gridArea: `${2 * col.row + 2} / ${col.at}`, "--skip": col.skip }}
              >
                {col.final && (
                  <div className={classes("champ", champ && "crowned", champ && !final.decided && "mine", lit.includes(champ?.key) && "lit")}>
                    <Crown size={26} />
                    {champ ? <Orb src={champ.logo} size={52} name={champ.name} /> : <span className="bt-slot" />}
                    <b className="ellipsis">{champ?.name ?? (picking ? "Pick the final" : "To be decided")}</b>
                    <small>
                      {champ && sim && "Simulated "}
                      {champ && !sim && !final.decided && "Your "}
                      {stage ? `${stage} winner` : "champion"}
                    </small>
                  </div>
                )}
                {col.keys.map((k, i) => (
                  <div
                    key={k}
                    className={classes(
                      "bk-slot",
                      col.prev.some((x) => fed(k, x)) && "in",
                      col.prev.some((x) => fed(k, x) && through(x)) && "in-lit",
                      col.next.some((x) => fed(x, k)) && (col.next.length * 2 === col.keys.length ? (i % 2 ? "up" : "down") : "on"),
                      col.row > 0 && col.at === n && "rise",
                      through(k) && "lit",
                    )}
                  >
                    <Match
                      graph={graph}
                      k={k}
                      n={col.keys.length > 1 ? i + 1 : null}
                      res={r[k]}
                      drops={drops[k]}
                      prob={prob}
                      picking={picking}
                      mine={picks[k]}
                      sim={sim}
                      step={step}
                      lit={lit}
                      point={point}
                      onPick={(e, team) => choose(e, k, team)}
                    />
                  </div>
                ))}
              </div>
            </Fragment>
          ))}
        </div>
      </div>
      {picking && oddsBoard}
    </div>
  );
}
