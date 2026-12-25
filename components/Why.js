"use client";
// "Why this number" as a walk: the chance starts at 50–50, every factor pulls it toward one team, and it lands
// on the headline. Switch a factor off and the rest walk again without it (lib/whatif.js).
import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { walk } from "@/lib/whatif";
import { pct, signed } from "./ui";
import { reducedMotion } from "./widgets";

// A factor missing here gets the wording several of them share: "Without score so far".
const WHAT_IF = {
  rating: "the ratings are wrong",
  players: "the role matchups don't matter",
  h2h: "past meetings don't matter",
  maps: "the maps don't matter",
  market: "you don't trust the bookmakers",
  score: "the score so far doesn't count",
};

// Team 1 pulls left and team 2 right, so a chance for team 1 sits this far along the line, in hundredths.
const at = (p) => 100 - p * 100;

export default function Why({ factors, t1, t2 }) {
  const box = useRef(null);
  const [off, setOff] = useState(null); // keys switched off; null until someone tries it
  const [held, setHeld] = useState(false); // waits at 50–50 until the card is on screen
  useEffect(() => {
    if (reducedMotion()) return undefined;
    setHeld(true);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        setHeld(false);
      },
      { rootMargin: "0px 0px -30% 0px" },
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const gone = factors.filter((f) => off?.includes(f.key));
  const { steps, p } = walk(factors, off ?? []);
  const headline = walk(factors).p;
  const lead = p >= 0.5 ? t1 : t2;
  const side = p >= 0.5 ? "t1" : "t2";
  const chance = (x) => (Math.abs(x - 0.5) < 0.0005 ? "50–50" : `${x > 0.5 ? t1.tag : t2.tag} ${pct(Math.max(x, 1 - x))}`);
  const same = Math.abs(p - headline) < 0.0005; // a factor that isn't pulling yet changes nothing when it goes
  const premise =
    gone.length === 1 && WHAT_IF[gone[0].key]
      ? `If ${WHAT_IF[gone[0].key]}`
      : `Without ${new Intl.ListFormat("en").format(gone.map((f) => f.label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())))}`;
  const [now, was] = [chance(p), chance(headline)];
  const answer = same ? `no change, still ${was}` : now === was ? `still roughly ${was}` : `roughly ${now}, not ${was}`;
  const toggle = (key) => setOff((keys) => (keys?.includes(key) ? keys.filter((k) => k !== key) : [...(keys ?? []), key]));
  const reset = () => {
    box.current.querySelector("[aria-checked=false]")?.focus({ preventScroll: true }); // the button is about to go
    setOff([]);
  };

  return (
    <div className="why" ref={box} data-held={held ? "" : undefined} data-touched={off ? "" : undefined}>
      <div className="why-row why-head">
        <p className="small muted">Every match starts at 50–50. Each factor pulls the chance toward one team, by win-probability points.</p>
        <div className="why-ends">
          <b className="t1">◀ {t1.name}</b>
          <span>75%</span>
          <span>50–50</span>
          <span>75%</span>
          <b className="t2">{t2.name} ▶</b>
        </div>
        <span className="why-now muted">So far</span>
      </div>
      <ol>
        {steps.map((s, i) => {
          const on = !off?.includes(s.key);
          const pull = s.to - s.from;
          const none = Math.abs(pull) < 0.0005;
          const helps = pull > 0 ? 1 : 2;
          return (
            <li key={s.key} className="why-row" data-off={on ? undefined : ""} style={{ "--i": i, "--from": at(s.from), "--to": at(held ? s.from : s.to) }}>
              <button type="button" className="why-factor" role="switch" aria-checked={on} onClick={() => toggle(s.key)}>
                <i />
                <span>
                  <b>{s.label}</b>
                  <small>{s.detail}</small>
                </span>
              </button>
              <div className="pull" style={{ "--c": none || !on ? "var(--dim)" : `var(--t${helps})` }}>
                <i className="why-in" />
                <i className="why-out" />
                <i className="pull-trail" />
                <i className="pull-dot" />
                <b className={`pull-by ${none || !on ? "muted" : `t${helps}`}`} data-left={helps === 1 ? "" : undefined}>
                  {!on ? "switched off" : none ? "±0.0" : `${signed(Math.abs(pull) * 100, 1)} ${helps === 1 ? t1.tag : t2.tag}`}
                </b>
              </div>
              <b className="why-now">{chance(s.to)}</b>
            </li>
          );
        })}
      </ol>
      <div className="why-row why-end" style={{ "--i": steps.length, "--to": at(p) }}>
        <div className="why-if" aria-live="polite">
          {!gone.length ? (
            <p className="small muted">Don&apos;t buy one of these? Switch it off and see roughly where the number lands without it.</p>
          ) : (
            <>
              <p>{gone.length === factors.length ? "With every factor off, any match is a coin flip." : `${premise}: ${answer}.`}</p>
              {!same && <p className="tiny muted">Rough, because the factors build on each other.</p>}
              <button type="button" className="btn" onClick={reset}>
                <RotateCcw size={16} /> Put {gone.length === 1 ? "it" : "them"} back
              </button>
            </>
          )}
        </div>
        <div className="pull">
          <i className="why-in" />
          <div className="why-total">
            <b className={`${side} big`}>
              {!same && <small>≈</small>}
              {pct(Math.max(p, 1 - p))}
            </b>
            <span>{gone.length === factors.length ? "each way" : `${lead.name} to win`}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
