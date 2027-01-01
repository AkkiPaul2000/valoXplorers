"use client";
// Pick'em: call a match, see what the model says, and get graded as results come in. Picks live in this browser (localStorage),
// keyed by match id with the model's chance at pick time. With RACE, the model is graded on the same matches.
import { useEffect, useState } from "react";
import { Link } from "./widgets";
import { ArrowRight, Check, Flame, Share2, X } from "lucide-react";
import { RACE, grade, isUpset, keep, readPicks, readResults, shareText } from "@/lib/pickem";
import { load, save } from "@/lib/saved";
import { COPY, LIVE_NOW } from "@/lib/site";
import Field, { lightsAt } from "./Field";
import { Empty, Orb, SectionHead, pct, shortDate } from "./ui";
import { burst, startsIn, useClock } from "./widgets";

const KEY = "valoxplorers-pickem";
const RESULTS = "valoxplorers-pickem-results"; // the matches you called that have finished, as of your last visit

const both = (m) => m.teams.map((t) => t.tag).join(" vs ");
const when = (m) => (m.live ? LIVE_NOW.toLowerCase() : m.starts);

// ---------- One match ----------

function verdict({ teams, live, p: now }, { side, p }) {
  if (p == null) return "One of these teams is new to the model, so it sits this one out. Your call still counts.";
  const [name, wins] = [teams[side - 1].tag, Math.round(100 * (side === 1 ? p : 1 - p))];
  const moved = !live && now != null && pct(now) !== pct(p) ? ` It says ${pct(side === 1 ? now : 1 - now)} now.` : "";
  return isUpset({ side, p })
    ? `The model has ${name} winning ${wins} in 100. You need this to be one of them.${moved}`
    : `You're with the model: it has ${name} winning ${wins} in 100.${moved}`;
}

// fresh: true right after your first call here, false after you changed it, undefined if you haven't touched it on
// this visit. Only what you just did gets a show.
function PickCard({ m, pick, fresh, onPick }) {
  const p = pick?.p;
  const ahead = p == null ? null : Math.round(p * 100);
  return (
    <article
      id={`pick-${m.id}`}
      className="card pick"
      data-called={pick ? "" : undefined}
      data-fresh={fresh}
      style={{ "--met": fresh && ahead != null ? `${lightsAt(Math.max(ahead, 100 - ahead))}ms` : "0ms" }}
    >
      <header className="pick-head">
        <span>
          <Link href={`/event/${m.eventId}`} prefetch={false}>
            {m.event}
          </Link>
          <small>{m.series}</small>
        </span>
        <b className={m.live ? "loss" : undefined}>
          {m.live && <span className="live-dot" />} {m.live ? LIVE_NOW : m.starts}
        </b>
      </header>
      <div className="keys">
        {m.teams.map((t, i) => {
          const chosen = pick?.side === i + 1;
          return (
            <button
              key={i}
              type="button"
              className="key"
              aria-label={`${t.tag}, ${t.name}`}
              aria-pressed={chosen}
              disabled={m.closed}
              onClick={(e) => onPick(e, i + 1)}
            >
              <Orb src={t.logo} size={64} name={t.tag} />
              <b>{t.tag}</b>
              {chosen && <Check className="key-check" size={18} strokeWidth={3} aria-hidden="true" />}
              {chosen && isUpset(pick) && (
                <span className="upset" onAnimationEnd={(e) => burst(e, "var(--orange)", "var(--yellow)")}>
                  <Flame size={15} /> Upset call
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="pick-chance">
        <b className={p == null ? "dim" : "t1 big"}>{p == null ? "?" : `${ahead}%`}</b>
        <small>The model&apos;s chances</small>
        <b className={p == null ? "dim" : "t2 big"}>{p == null ? "?" : `${100 - ahead}%`}</b>
        <Field
          race={fresh && p != null}
          runs={
            p == null
              ? []
              : [
                  [ahead, "t1"],
                  [100 - ahead, "t2"],
                ]
          }
        />
      </div>
      <p className="small muted" aria-live="polite">
        {pick ? verdict(m, pick) : "Who wins? Press a team to call it, and a hundred dots show you what the model thinks."}
      </p>
      <Link href={`/match/${m.id}`} prefetch={false} className="pick-more">
        Match preview <ArrowRight size={14} />
      </Link>
    </article>
  );
}

// ---------- The race ----------

// The scoreboard's headline and what to make of it. first: the next match you've called.
function headline(g, open, first) {
  if (g.rated) {
    return [
      g.lead > 0 ? `You lead by ${g.lead}.` : g.lead < 0 ? `The model leads by ${-g.lead}, for now.` : "Dead even.",
      g.upsets
        ? `Only matches where you disagree move the score. You did ${g.upsets === 1 ? "once" : `${g.upsets} times`}, and ${g.hits} of those came in.`
        : "You've agreed with the model every time, so nobody can pull ahead. Time for an upset call?",
    ];
  }
  if (g.calls.length)
    return [
      `You're ${g.you}–${g.calls.length - g.you}.`,
      g.upsets
        ? `You went against the favourite ${g.upsets === 1 ? "once" : `${g.upsets} times`}.`
        : "You've backed the favourite every time. Time for an upset call?",
    ];
  if (first) return ["Locked in.", `${both(first)} is up first. Calls are graded as results come in.`];
  if (!open.length) return ["Your turn is coming.", "Every match you call becomes a dot here, and gets graded once it's over."];
  return ["Your turn.", "Press a team below to call its match. The win chance stays hidden until you do."];
}

// A dot in the race. ok: true, false, "wait" for a call on a match still to be played, null for no call.
function Mark({ ok, model }) {
  return (
    <i data-ok={String(ok)} data-room={model ? "model" : undefined}>
      {ok === true && <Check size={15} strokeWidth={3.5} />}
      {ok === false && <X size={14} strokeWidth={3} />}
    </i>
  );
}

// One match you called: your dot, in a race over the model's, and what happened once you point at it. A call that came in since
// your last visit throws dots as it lands.
function Lap({ to, n, you, model, words, say, news }) {
  const on = () => say(words);
  const off = () => say(null);
  return (
    <Link
      href={to}
      prefetch={false}
      className="lap"
      data-split={typeof you === "boolean" && typeof model === "boolean" && you !== model ? "" : undefined}
      aria-label={words}
      style={{ "--i": n }}
      onPointerEnter={on}
      onPointerLeave={off}
      onFocus={on}
      onBlur={off}
      onAnimationEnd={news && you ? (e) => burst(e, "var(--pink)", "var(--yellow)") : undefined}
    >
      <Mark ok={you} />
      {RACE && <Mark ok={model} model />}
    </Link>
  );
}

function Scoreboard({ g, open, waiting, picks, news }) {
  const [words, say] = useState(null);
  const [copied, setCopied] = useState(false);
  const n = g.calls.length;
  const called = open.filter((m) => picks[m.id]).length;
  const first = waiting.find((m) => picks[m.id]);
  const [title, text] = headline(g, open, first);
  const share = async () => {
    try {
      await navigator.clipboard.writeText(shareText(g, `${location.origin}${COPY ?? ""}/pickem`));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };
  const right = (ok) => (ok ? "right" : "wrong");
  const since = g.calls.filter((c) => news.includes(c.id));
  return (
    <section className="card tally">
      <div className="tally-side">
        <span>You</span>
        <b className="hl">{n ? `${g.you}–${n - g.you}` : called}</b>
        <small>{n ? `${pct(g.you / n)} called right` : `of ${open.length} called`}</small>
      </div>
      {RACE && (
        <div className="tally-side" data-room="model">
          <span>The model</span>
          <b className="hl">{n ? `${g.model}–${g.rated - g.model}` : open.filter((m) => m.p != null).length}</b>
          <small>{!n ? `of ${open.length} called` : g.rated ? `${pct(g.model / g.rated)}, same matches` : "no calls yet"}</small>
        </div>
      )}
      <div className="tally-mid">
        {since.length > 0 && (
          <b className="chip" style={{ "--c": "var(--accent)" }}>
            {since.length} new {since.length === 1 ? "result" : "results"} since your last visit, {since.filter((c) => c.you).length} called right
          </b>
        )}
        <h2>{title}</h2>
        <p className="muted">{text}</p>
      </div>
      {n + waiting.length > 0 && (
        <div className="race">
          <span aria-hidden="true">
            <b>You</b>
            {RACE && <b>The model</b>}
          </span>
          <div>
            {g.calls.map((c, i) => (
              <Lap
                key={c.id}
                n={news.includes(c.id) ? i + 14 : i}
                news={news.includes(c.id)}
                to={`/match/${c.id}`}
                you={c.you}
                model={c.model}
                say={say}
                words={`${c.teams[c.winner - 1]} beat ${c.teams[2 - c.winner]}. You were ${right(c.you)}${RACE ? `, the model ${c.model == null ? "had no call" : `was ${right(c.model)}`}` : ""}.`}
              />
            ))}
            {waiting.map((m, i) => (
              <Lap
                key={m.id}
                n={n + i}
                to={`#pick-${m.id}`}
                you={picks[m.id] ? "wait" : null}
                model={m.p == null ? null : "wait"}
                say={say}
                words={`${both(m)}, ${when(m)}. ${picks[m.id] ? `You called ${m.teams[picks[m.id].side - 1].tag}.` : "Not called yet."}`}
              />
            ))}
          </div>
          <p className="small muted">{words ?? (RACE ? "You on top, the model below. Oldest match first." : "One dot per match, oldest first.")}</p>
        </div>
      )}
      {(n > 0 || first) && (
        <div className="tally-foot">
          {n > 0 && (
            <dl className="facts">
              <div>
                <dt>Current streak</dt>
                <dd>
                  {g.streak} <small>right in a row</small>
                </dd>
              </div>
              <div>
                <dt>{RACE ? "Upsets called right" : "Upset calls"}</dt>
                <dd>
                  {RACE ? g.hits : g.upsets} <small>of {RACE ? g.upsets : n}</small>
                </dd>
              </div>
              {open.length > 0 && (
                <div>
                  <dt>Open matches called</dt>
                  <dd>
                    {called} <small>of {open.length}</small>
                  </dd>
                </div>
              )}
            </dl>
          )}
          <button type="button" className="btn primary" onClick={share}>
            <Share2 size={16} /> {copied ? "Copied!" : n ? "Share my record" : "Share my picks"}
          </button>
        </div>
      )}
    </section>
  );
}

// matches: open ones soonest first, live ones marked. results: finished ones, newest first. soon: the next one that still
// misses a team. from: the server's clock.
export default function Pickem({ matches: listed, results, soon, from }) {
  const now = useClock() ?? from;
  const matches = listed.map((m) => ({ ...m, starts: startsIn(m.time, now), closed: m.live || m.time <= now })); // calls close when it starts
  const [picks, setPicks] = useState({});
  const [fresh, setFresh] = useState({});
  const [past, setPast] = useState([]); // results of the matches you called, newest first
  const [news, setNews] = useState([]); // ids of the ones that came in since your last visit
  useEffect(() => {
    const saved = readPicks(load(KEY, {}));
    const known = readResults(load(RESULTS, null));
    const all = keep(saved, results, known ?? []);
    setPicks(saved);
    setPast(all);
    if (known) setNews((before) => [...before, ...all.map((r) => r.id).filter((id) => !known.some((k) => k.id === id))]);
    save(RESULTS, all);
  }, [results]);
  const choose = (e, m, side) => {
    if (picks[m.id]?.side !== side) burst(e, `var(--t${side})`, "var(--pink)");
    setFresh({ ...fresh, [m.id]: !picks[m.id] });
    // What's saved by now counts as well: another tab may have added to it.
    const next = { ...picks, ...readPicks(load(KEY, {})), [m.id]: { side, p: m.p, teams: m.teams.map((t) => t.tag), event: m.event } };
    setPicks(next);
    save(KEY, next);
  };

  const g = grade(picks, past);
  const open = matches.filter((m) => !m.closed);
  const shown = matches.filter((m) => !m.closed || picks[m.id]); // a match you called stays in sight while it's played
  const called = open.filter((m) => picks[m.id]).length;
  return (
    <>
      {shown.length + g.calls.length > 0 && <Scoreboard g={g} open={open} waiting={shown} picks={picks} news={news} />}
      <section className="stack" id="matches">
        <SectionHead
          title="Open matches"
          sub={open.length > 0 && "The model goes by team ratings, lineups and past meetings. The match preview shows how it gets to its number."}
        >
          {open.length > 0 && (
            <b className="chip" style={{ "--c": "var(--accent)" }}>
              {called === open.length ? `All ${called}` : `${called} of ${open.length}`} called
            </b>
          )}
        </SectionHead>
        {shown.length ? (
          <div className="calls">
            {shown.map((m) => (
              <PickCard key={m.id} m={m} pick={picks[m.id]} fresh={fresh[m.id]} onPick={(e, side) => choose(e, m, side)} />
            ))}
          </div>
        ) : (
          <Empty>
            No match is open right now. They show up here as soon as both teams are known.
            {soon && ` Next on the schedule: ${soon.event}, ${shortDate(soon.time)}.`}
          </Empty>
        )}
      </section>
      {g.calls.length > 0 && (
        <details className="card log">
          <summary>Match by match</summary>
          {[...g.calls].reverse().map((c) => (
            <Link key={c.id} href={`/match/${c.id}`} prefetch={false} className="list-row">
              {c.you ? <Check size={18} className="win" /> : <X size={18} className="loss" />}
              <span className="grow">
                <b>
                  {c.teams[c.winner - 1]} beat {c.teams[2 - c.winner]}
                </b>
                <small className="tiny muted">
                  You called {c.pick.teams[c.pick.side - 1]}
                  {isUpset(c.pick) && ", an upset"} · {c.event}
                </small>
              </span>
              {c.model != null && <span className={`tiny strong ${c.model ? "win" : "loss"}`}>model {c.model ? "right" : "wrong"}</span>}
            </Link>
          ))}
        </details>
      )}
    </>
  );
}
