"use client";
// Who wins each tournament: your call, good to change until the tournament starts, and how the earlier ones turned out. Kept in this
// browser. What it works out is in lib/mine.js.
import { useState } from "react";
import { Check, CircleHelp, Clock, Lock, Trophy, X } from "lucide-react";
import { callOf, closed, gradeCups, readCalls, same } from "@/lib/mine";
import { useSaved } from "@/lib/saved";
import { month } from "@/lib/teams";
import { Empty, Orb, SectionHead } from "./ui";
import { Link, burst, startsIn, useClock } from "./widgets";

const KEY = "valoxplorers-cups";

// open: { id, name, logo, dates, start, status, teams: best rated first, likely: not announced yet?, places: how many are still open }.
// won: tournament → its winner. from: the server's clock.
export default function CupCalls({ open, won, from }) {
  const now = useClock() ?? from;
  const [saved, change, lost] = useSaved(KEY, readCalls);
  const [fresh, setFresh] = useState(null); // id of the tournament you just made a call on: only that gets a show
  const calls = saved ?? {};
  const cups = open.filter((c) => !closed(c, now));
  const called = cups.filter((c) => calls[c.id]).length;
  const { list, over, right } = gradeCups(calls, { open, won });
  const past = list.filter((c) => !cups.some((cup) => cup.id === c.key));
  const choose = (e, cup, team) => {
    if (closed(cup, Date.now())) return; // our clock goes by the minute
    change((all) => ({ ...all, [cup.id]: callOf(cup, team) }));
    setFresh(cup.id);
    burst(e, "var(--pink)", "var(--yellow)");
  };
  return (
    <>
      <section className="stack" id="cups">
        <SectionHead
          title="Who wins the tournament?"
          sub={
            lost
              ? "Your browser doesn't let us save your calls, so they're gone when you close this page."
              : cups.length > 0 && "Press the team that takes it all. The number is our rating, and you can change your call until the tournament starts."
          }
        >
          {cups.length > 0 && (
            <b className="chip" style={{ "--c": "var(--accent)" }} aria-live="polite">
              {called} of {cups.length} called
            </b>
          )}
        </SectionHead>
        {cups.length > 0 ? (
          <div className={`cups ${cups.length > 1 ? "lists" : ""}`}>
            {cups.map((c) => (
              <Cup key={c.id} cup={c} call={calls[c.id]} now={now} fresh={fresh === c.id} onCall={(e, team) => choose(e, c, team)} />
            ))}
          </div>
        ) : (
          <Empty>No tournament is open for calls right now. The next ones show up here as soon as we know who&apos;s likely to play.</Empty>
        )}
      </section>
      {past.length > 0 && (
        <section className="stack">
          <SectionHead title="Your tournament calls so far" />
          <div className="card cup-past">
            {over > 0 && (
              <p className="tally-side">
                <b className="hl">{right}</b>
                <small>of {over} right</small>
              </p>
            )}
            <div className="grow">
              {past.map((c) => (
                <Past key={c.key} c={c} />
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}

function Cup({ cup, call, now, fresh, onCall }) {
  const { id, name, logo, dates, start, teams, likely, places } = cup;
  const at = call ? teams.findIndex((t) => same(call, t)) : -1;
  const team = teams[at];
  return (
    <article className="card cup-card" data-called={call ? "" : undefined} data-fresh={fresh ? "" : undefined}>
      <header>
        <Orb src={logo} size={56} name={name} />
        <div className="grow">
          <h3>
            <Link href={`/event/${id}`} prefetch={false}>
              {name}
            </Link>
          </h3>
          <span className="small muted">
            {dates} ·{" "}
            <span style={{ whiteSpace: "nowrap" }}>
              {teams.length} {likely && "likely "}teams{places > 0 && `, ${places} more to come`}
            </span>
          </span>
        </div>
        <span className="chip">
          <Clock size={13} /> Closes {startsIn(start, now)}
        </span>
      </header>
      <fieldset className="cup-keys">
        <legend className="sr-only">Who wins {name}?</legend>
        {teams.map((t, i) => (
          <label key={t.id ?? t.name} className="key">
            <input type="radio" name={`cup-${id}`} checked={i === at} onChange={(e) => onCall(e, t)} />
            <Orb src={t.logo} size={44} name={t.name} />
            <b className="clamp2">{t.name}</b>
            <small>{t.rating ?? "No rating"}</small>
            {i === at && <Check className="key-check" size={16} strokeWidth={3} aria-hidden="true" />}
          </label>
        ))}
      </fieldset>
      <div className="cup-call">
        <span className="cup-slot" key={call?.name}>
          {call ? <Orb src={team?.logo} size={60} name={call.name} /> : <Trophy size={26} />}
        </span>
        <p>
          <small>{call ? "Your call" : "Who takes it?"}</small>
          <b className="display">{call ? (team ?? call).name : "Press a team"}</b>
        </p>
        <p className="small muted">
          {call &&
            (team
              ? team.rating
                ? `#${at + 1} of ${teams.length} by our rating`
                : "We haven't seen a match of theirs yet"
              : "Not among the teams any more. Press another one, or leave it.")}
          {team?.rating && (
            <span className="cup-dots" aria-hidden="true">
              {teams.map((t, i) => (
                <i key={t.id ?? t.name} data-on={i === at ? "" : undefined} />
              ))}
            </span>
          )}
        </p>
      </div>
    </article>
  );
}

// A call on a tournament that has started: right, wrong, still open, or nobody can tell.
function Past({ c }) {
  const [Icon, tone, words] = c.won
    ? c.right
      ? [Check, "win", `${c.won.name} won it, as you called.`]
      : [X, "loss", `${c.won.name} won it. You called ${c.name}.`]
    : c.on
      ? [Lock, "muted", `Being played. You called ${c.name}.`]
      : [CircleHelp, "dim", `You called ${c.name}. No result known.`];
  const Row = c.won || c.on ? Link : "div";
  return (
    <Row {...(Row === Link && { href: `/event/${c.key}`, prefetch: false })} className="list-row">
      <Icon size={18} className={tone} aria-hidden="true" />
      <span className="grow">
        <b>{c.cup}</b>
        <small className="small muted">{words}</small>
      </span>
      {c.start > 0 && <span className="tiny dim">{month(c.start)}</span>}
    </Row>
  );
}
