// Server components shared by several pages: match lists, the score strip and what a page says when it has no data.
import { ArrowRight, Target } from "lucide-react";
import { getResults, getStatus, getUpcoming, isLive, known } from "@/lib/data";
import { COPY, LIVE } from "@/lib/site";
import { Grade, Logo, Orb, ProbBar, SectionHead, pct, shortDate } from "./ui";
import { Days, Filter, Link, StartsIn } from "./widgets";

export const slug = (s = "") =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "x";

const Starts = ({ m }) => <StartsIn ts={m.time} from={Date.now()} />;

// The clearest favourites among these matches, clearest first. Live ones are out: there the score does the talking.
export const clearest = (matches, n) =>
  matches
    .filter((m) => m.p != null && !isLive(m))
    .sort((a, b) => Math.abs(b.p - 0.5) - Math.abs(a.p - 0.5))
    .slice(0, n);

export function Favourites({ matches, n = 6 }) {
  const best = clearest(matches, n);
  if (!best.length) return null;
  return (
    <section className="stack reveal" data-room="matches">
      <SectionHead
        icon={<Target size={18} />}
        title="Clearest favourites"
        sub="Where the model sees the biggest difference on the schedule. Open a match for the full case, and for what speaks against it."
      >
        <Link href="/matches" className="btn">
          Every match <ArrowRight size={16} />
        </Link>
      </SectionHead>
      <div className="card">
        {best.map((m) => {
          const [team, other] = m.p >= 0.5 ? m.teams : [m.teams[1], m.teams[0]];
          return (
            <Link key={m.id} href={`/match/${m.id}`} prefetch={false} className="list-row">
              <Logo src={team.logo} size={30} />
              <span className="grow" style={{ minWidth: 0 }}>
                <b>{team.name}</b> <span className="muted">against {other.name}</span>
                <span className="row tiny muted" style={{ marginTop: 4, gap: 8 }}>
                  <Grade p={m.p} />
                  <span className="ellipsis">
                    <Starts m={m} /> · {m.event}
                  </span>
                </span>
              </span>
              <b className="display right" style={{ fontSize: "1.25rem" }}>
                {pct(Math.max(m.p, 1 - m.p))}
              </b>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export const undecided = (m) => !m.teams.some((t) => t.id);

// One schedule row, read like a fixture: team 1, the chances or the score, team 2. The whole row opens the match (a
// stretched link) and the tournament name is its own link on top, so tournaments are one click away from every schedule.
export function MatchRow({ m }) {
  const live = isLive(m);
  const done = m.state === "final";
  const side = (t) => (
    <span className="mrow-team" data-out={(done && !t.winner) || !t.id ? "" : undefined}>
      <Logo src={t.logo} size={22} />
      <b className="ellipsis">{t.id ? t.name : "To be decided"}</b>
      {t.winner && <small className="win">won</small>}
    </span>
  );
  return (
    <div className="mrow" data-s={live ? "live" : done ? "results" : "upcoming"} data-e={slug(m.event)}>
      <b className="mrow-when">
        {live ? (
          <span className="loss">
            <span className="live-dot" /> {LIVE}
          </span>
        ) : done ? (
          "Final"
        ) : (
          <Starts m={m} />
        )}
      </b>
      <Link href={`/match/${m.id}`} prefetch={false} className="mrow-game stretch">
        {side(m.teams[0])}
        <span className="mrow-mid">
          {(live || done) && (
            <b className="display">
              {m.teams[0].score}–{m.teams[1].score}
            </b>
          )}
          {!done && (m.p != null ? <ProbBar p={m.p} /> : !live && <span className="small muted">vs</span>)}
          {!done && !live && m.p != null && (
            <span className="row center" style={{ marginTop: 6 }}>
              <Grade p={m.p} />
            </span>
          )}
        </span>
        {side(m.teams[1])}
      </Link>
      <div className="mrow-event">
        <Logo src={m.icon} size={26} />
        <span>
          <Link href={`/event/${m.eventId}`} prefetch={false} className="ellipsis above">
            {m.event}
          </Link>
          <small className="ellipsis">{m.series}</small>
        </span>
      </div>
    </div>
  );
}

// Rail card for upcoming matches.
export function MatchCard({ m }) {
  const live = isLive(m);
  return (
    <Link href={`/match/${m.id}`} prefetch={false} className="card mcard glow">
      <div className="row between tiny">
        <span className="row strong" style={{ gap: 6, flexShrink: 0 }}>
          {live ? (
            <>
              <span className="live-dot" /> {LIVE}
            </>
          ) : (
            <Starts m={m} />
          )}
        </span>
        <span className="dim ellipsis">{m.series}</span>
      </div>
      <div className="mcard-teams">
        {m.teams.flatMap((t, i) => [
          i ? (
            <span key="vs" className="vs">
              {live ? m.teams.map((x) => x.score).join("–") : "vs"}
            </span>
          ) : null,
          <div key={i} className="team">
            <Orb src={t.logo} size={60} name={t.name} />
            <span className={i ? "t2" : "t1"}>{t.name}</span>
          </div>,
        ])}
      </div>
      {m.p != null ? <ProbBar p={m.p} /> : <span className="tiny muted">New to us: no rating yet</span>}
      <span className="tiny muted ellipsis">{m.event}</span>
    </Link>
  );
}

// Broadcast-style score strip under the header: live matches, then the latest results. The strip is
// doubled so the scroll loops seamlessly; the copy is hidden from screen readers and the tab order.
export async function Ticker() {
  const [upcoming, results] = await Promise.all([getUpcoming(), getResults()]);
  const items = [...upcoming.filter((m) => isLive(m) && known(m)), ...results.slice(0, 14)];
  if (!items.length) return null;
  const strip = (copy) =>
    items.map((m) => {
      const [a, b] = m.teams;
      return (
        <Link key={m.id} href={`/match/${m.id}`} prefetch={false} className="tick" tabIndex={copy ? -1 : undefined}>
          <b className={isLive(m) ? "live" : undefined}>{isLive(m) ? LIVE : "FT"}</b>
          <span className={a.winner || isLive(m) ? "strong" : "muted"}>{a.name}</span>
          <b className="display">
            {a.score}–{b.score}
          </b>
          <span className={b.winner || isLive(m) ? "strong" : "muted"}>{b.name}</span>
        </Link>
      );
    });
  return (
    <div className="ticker" role="region" aria-label="Live and latest scores">
      <div className="ticker-track">
        <span>{strip(false)}</span>
        <span aria-hidden="true">{strip(true)}</span>
      </div>
    </div>
  );
}

// A tournament's matches without a team yet, soonest first, as one row that leads to it.
function OpenRow({ matches }) {
  const { event, eventId, icon } = matches[0];
  const [from, to] = [matches[0], matches.at(-1)].map((m) => shortDate(m.time));
  return (
    <div className="mrow" data-s="upcoming" data-e={slug(event)}>
      <b className="mrow-when">{from === to ? from : `${from} – ${to}`}</b>
      <Link href={`/event/${eventId}`} prefetch={false} className="mrow-game stretch">
        <span className="small muted">{matches.length === 1 ? "1 match" : `${matches.length} matches`}</span>
      </Link>
      <div className="mrow-event">
        <Logo src={icon} size={26} />
        <b className="ellipsis">{event}</b>
      </div>
    </div>
  );
}

// Matches grouped by day, with a filter per tournament. Those without a team come last, one line per tournament, so a playoff
// nobody has reached yet doesn't bury the matches you can look at.
export function Schedule({ list: all }) {
  if (!all.length) return null;
  const list = all.filter((m) => !undecided(m));
  const open = [...Map.groupBy(all.filter(undecided), (m) => m.eventId).values()];
  const tournaments = Object.entries(Object.groupBy(list, (m) => m.event))
    .map(([name, matches]) => ({ value: slug(name), label: name, count: matches.length }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
  const items = list.map((m) => ({ id: m.id, time: m.time, event: slug(m.event), row: <MatchRow m={m} /> }));
  return (
    <div className="schedule">
      <Filter attr="e" color="var(--yellow)" options={[{ value: "all", label: "All tournaments" }, ...tournaments]}>
        <Days items={items} from={COPY ? null : Date.now()} />
        {open.length > 0 && (
          <section className="day" data-e={open.map(([m]) => slug(m.event)).join(" ")}>
            <h2 className="day-label">Teams to be decided</h2>
            {open.map((matches) => (
              <OpenRow key={matches[0].eventId} matches={matches} />
            ))}
          </section>
        )}
      </Filter>
    </div>
  );
}

// What a page says when there's nothing to show yet, and what to do about it.
export async function Outage() {
  const { failed, loading } = await getStatus();
  const [title, text] = /missing/.test(failed)
    ? [
        "One step left: your GRID key",
        <>
          The matches on this site come from GRID, which gives out Riot&apos;s official data for free. Sign up at{" "}
          <a href="https://riot.grid.gg/register" target="_blank" rel="noopener noreferrer" className="strong">
            riot.grid.gg/register
          </a>
          , write <code>GRID_API_KEY=</code> and your key into a file called <code>.env.local</code> next to package.json, and start the site again.
        </>,
      ]
    : /accept the key/.test(failed)
      ? ["GRID doesn't accept the key", "Check the GRID_API_KEY line in .env.local. A new account may still be waiting for its approval."]
      : loading
        ? ["Loading two years of matches", "The first start takes about half an hour. The newest matches come first, and this page fills in by itself."]
        : [
            "No match data yet",
            failed ? `GRID isn't answering right now (${failed}). This page fills in by itself once it does.` : "This page fills in as soon as there is some.",
          ];
  return (
    <section className="card stack" style={{ justifyItems: "center", textAlign: "center", padding: "44px 22px", gap: 10 }}>
      <h2>{title}</h2>
      <p className="muted" style={{ maxWidth: 560 }}>
        {text}
      </p>
    </section>
  );
}
