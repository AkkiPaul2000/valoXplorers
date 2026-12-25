import { Fragment, Suspense } from "react";
import { Link } from "@/components/widgets";
import { notFound } from "next/navigation";
import { ArrowUpRight, CalendarDays, Check, Coins, Crown, Dices, GitBranch, Layers, MapPin, Target, Trophy } from "lucide-react";
import { stageOf } from "@/lib/bracket";
import { getBracket, getEvent, getEventMatches, getTournamentInfo, isLive } from "@/lib/data";
import Bracket from "@/components/Bracket";
import { MatchRow } from "@/components/live";
import { CardHead, Crumbs, Empty, Flag, JsonLd, Orb, Outage, Page, SectionHead, SubNav, pct } from "@/components/ui";
import { dateRange } from "@/lib/season";
import { absolute, pageMeta } from "@/lib/site";
import { AutoRefresh, LocalTime } from "@/components/widgets";

export const revalidate = 600;
export const generateStaticParams = async () => [];

// One sentence for search results and link previews.
const summary = (e) =>
  `${e.name}${e.dates ? ` (${e.dates})` : ""}${e.location ? ` in ${e.location}` : ""}${e.prize ? `, ${e.prize} prize pool` : ""}: format, live bracket, title odds, schedule and team rosters.`;

export async function generateMetadata({ params }) {
  const { id } = await params;
  const event = await getEvent(id).catch(() => undefined);
  if (!event)
    return pageMeta({ title: "Valorant tournament", description: "Valorant tournament format, bracket and schedule.", path: `/event/${id}`, noindex: true });
  return pageMeta({
    title: `${event.name}: bracket, schedule & prize pool`,
    description: summary(event),
    path: `/event/${id}`,
    image: `/event/${id}/opengraph-image`,
  });
}

// A date as YYYY-MM-DD in the same local time span() parsed it in.
const ymd = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// The tournament as a SportsEvent for search engines: dates, place, teams.
function eventLd(event, id) {
  const when = span(event.dates, yearOf(event));
  const online = !event.location || /online/i.test(event.location);
  return {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: event.name,
    description: summary(event),
    sport: "Valorant",
    url: absolute(`/event/${id}`),
    ...(event.logo && { image: event.logo }),
    ...(when && { startDate: ymd(when[0]), ...(when[1] && { endDate: ymd(when[1]) }) }),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: `https://schema.org/${online ? "Online" : "Offline"}EventAttendanceMode`,
    location: online
      ? { "@type": "VirtualLocation", url: `https://www.vlr.gg/event/${id}` }
      : { "@type": "Place", name: event.location, address: event.location },
    ...(event.teams.length && {
      competitor: event.teams.map((t) => ({ "@type": "SportsTeam", name: t.name, ...(t.id && { url: absolute(`/team/${t.id}`) }) })),
    }),
  };
}

const DAY = 864e5;
const finished = (m) => m.teams.some((t) => t.score != null) && !isLive(m);

const yearOf = (event) => (event.dates.match(/\d{4}/g) ?? event.name.match(/20\d\d/g))?.at(-1) ?? new Date().getFullYear();

// "Sep 24–Oct 4", "Oct 7–18" or "Oct 18" in the given year → [start, end] in ms; an end still "TBD" is null.
function span(dates = "", year) {
  const [a, b = a] = dates.split(/\s*[–-]\s*/).map((s) => s.replace(/,?\s*\d{4}$/, "").trim());
  const start = Date.parse(`${a} ${year}`);
  let end = Date.parse(`${/^\d/.test(b) ? `${a.match(/[A-Za-z]+/)?.[0]} ${b}` : b} ${year}`);
  if (end < start) end = Date.parse(`${b} ${Number(year) + 1}`);
  return Number.isFinite(start) ? [start, Number.isFinite(end) ? end + DAY - 1 : null] : null;
}

// Where the tournament stands: its stages in order, one dot per match on the day it's played. A stage without a match
// list goes by its dates.
function Stages({ event, matches }) {
  const now = Date.now();
  const stages = [...event.stages].reverse().map((s) => {
    const own = matches.filter((m) => m.event === s.name);
    const played = own.filter(finished).length;
    const [start, end] = span(s.dates, yearOf(event)) ?? [Infinity];
    const dated = now < start ? "next" : end && now > end ? "done" : "now";
    const state = own.length ? (played === own.length ? "done" : played || own.some(isLive) ? "now" : "next") : dated;
    const days = {};
    for (const m of own) (days[m.day] ??= []).push(m);
    return { ...s, own, played, state, days: Object.entries(days) };
  });
  if (!stages.length) return null;
  return (
    <ol className="flow">
      {stages.map((s, i) => (
        <li key={s.name} data-state={s.state}>
          <div className="row">
            <span className="flow-step">{s.state === "done" ? <Check size={17} aria-label="Done" /> : i + 1}</span>
            <div>
              <b>{s.name}</b>
              <div className="small muted">
                {[
                  /^(TBD)?$/.test(s.dates) ? "Dates to be announced" : dateRange(s.dates),
                  s.own.length > 0 ? `${s.played} of ${s.own.length} played` : { done: "done", now: "under way" }[s.state],
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
          </div>
          {s.own.length > 0 && (
            <div className="flow-days" role="img" aria-label={`One dot per match: ${s.played} of ${s.own.length} played over ${s.days.length} days`}>
              {s.days.map(([day, list], d) => {
                const [, month, date] = day.match(/([A-Z][a-z]{2})[a-z]* (\d+), \d{4}/) ?? ["", "", ""];
                const label = d && s.days[d - 1][0].includes(month) ? date : `${month} ${date}`;
                return (
                  <span key={day}>
                    <span style={{ gridTemplateRows: `repeat(${Math.min(5, list.length)}, auto)` }}>
                      {list.map((m) => (
                        <i
                          key={m.id}
                          data-s={isLive(m) ? "live" : finished(m) ? "done" : undefined}
                          title={`${m.series}: ${m.teams.map((t) => (t.score == null ? t.name : `${t.name} ${t.score}`)).join(" vs ")}`}
                        />
                      ))}
                    </span>
                    {(s.days.length <= 14 || !d || d === s.days.length - 1) && <small>{label}</small>}
                  </span>
                );
              })}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

// The favourite out of a hundred simulations of the bracket, or the winner once its final is played.
function Favourite({ event, bracket, stage }) {
  const { graph, odds } = bracket;
  const final = graph.nodes[graph.final];
  const winner = final?.teams[final.winner];
  const [key, top] = Object.entries(odds).sort((a, b) => b[1].title - a[1].title)[0] ?? [];
  if (!winner && !top?.title) return null;
  const team =
    winner ??
    Object.values(graph.nodes)
      .flatMap((n) => n.teams)
      .find((t) => t?.key === key);
  const of100 = winner ? 100 : Math.round(top.title * 100);
  return (
    <a href={winner ? "#bracket" : `#roll-${event.id}`} className={`fav${winner ? " won" : ""}`}>
      <span className="row">
        <Orb src={team.logo} size={46} name={team.name} />
        <span>
          <small>{stage ? `${winner ? "Won" : "Favourite to win"} ${stage}` : winner ? "Champion" : "Title favourite"}</small>
          <b>{team.name}</b>
        </span>
        {winner && <Crown size={26} />}
      </span>
      {!winner && (
        <>
          <span className="fav-odds">
            <span className="ten" aria-hidden="true">
              {Array.from({ length: 100 }, (_, i) => (
                <i key={i} data-on={i < of100 ? "" : undefined} style={{ "--n": i }} />
              ))}
            </span>
            <span>
              <b className="display">{of100}</b> of 100 simulated {stage ? "brackets" : "tournaments"}
            </span>
          </span>
          <span className="btn">
            <Dices size={16} /> Roll the rest
          </span>
        </>
      )}
    </a>
  );
}

// The written format comes from Liquipedia (VLR doesn't publish one). undefined: no answer; null: no page.
async function TournamentFormat({ event }) {
  const info = await getTournamentInfo(event.name).catch(() => undefined);
  const facts = [
    ["Tier", info?.tier],
    ["Played", info?.type],
    ["Venue", [info?.venue, info?.city].filter(Boolean).join(", ")],
    ["Organizer", info?.organizer],
    ["Patch", info?.patch],
  ].filter(([, value]) => value);
  return (
    <div className="format">
      {info?.format.length ? (
        <ul>
          {info.format.map((b, i) => (
            <li key={i} data-depth={b.depth} style={{ "--depth": b.depth - 1 }}>
              {/* The numbers people scan for stand out. */}
              {b.text.split(/\b(Bo\d|top \d+|\d+ (?:teams|groups))\b/i).map((part, j) => (j % 2 ? <b key={j}>{part}</b> : part))}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>
          {info === undefined
            ? "Liquipedia, where the written format comes from, isn't answering right now."
            : "We couldn't find a written format for this tournament on Liquipedia yet."}
        </Empty>
      )}
      {facts.length > 0 && (
        <dl>
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {info && (
        <a href={info.url} target="_blank" rel="noopener noreferrer" className="small muted">
          Format from Liquipedia (CC-BY-SA) <ArrowUpRight size={13} />
        </a>
      )}
    </div>
  );
}

// For bracket layouts the graph doesn't know (several groups on one page): columns as VLR lists them.
function PlainBracket({ bracket }) {
  return (
    <div className="bk">
      <h3>{bracket.name}</h3>
      <div className="bk-scroll">
        <div className="bk-grid" style={{ "--cols": bracket.cols.length }}>
          {bracket.cols.map((col, c) => (
            <Fragment key={col.label}>
              <span className="bk-label" style={{ gridArea: `1 / ${c + 1}` }}>
                {col.label}
              </span>
              <div className="bk-col" style={{ gridArea: `2 / ${c + 1}` }}>
                {col.matches.map((m, i) => {
                  const done = m.teams.some((t) => t.winner);
                  const body = (
                    <>
                      <div className="bm-head">
                        <span>{m.time ? <LocalTime ts={m.time} short /> : `Match ${i + 1}`}</span>
                        {done && <b>Final</b>}
                      </div>
                      {m.teams.map((t, j) => (
                        <div key={j} className={`bt${t.winner ? " won" : done ? " lost" : ""}`}>
                          <Orb src={t.logo} size={22} name={t.name} />
                          <span className="ellipsis">{t.name}</span>
                          <b>{t.score ?? ""}</b>
                        </div>
                      ))}
                    </>
                  );
                  return (
                    <div key={m.id ?? i} className="bk-slot">
                      {m.id ? (
                        <Link href={`/match/${m.id}`} prefetch={false} className="bm">
                          {body}
                        </Link>
                      ) : (
                        <div className="bm">{body}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}

const MEDALS = ["#ffcf4a", "#dfe3ee", "#e7a46f"];
const money = (s) => Number(s.match(/\d[\d,.]*/)?.[0].replace(/,/g, "")) || 0;

// One row per place: what it pays, that amount against the first prize, and who took it.
function Prizes({ event }) {
  const names = Object.fromEntries(event.teams.map((t) => [t.id, t.name]));
  const places = [];
  for (const p of event.prizes) {
    if (places.at(-1)?.place !== p.place) places.push({ ...p, teams: [], open: 0 });
    if (p.team === "TBD") places.at(-1).open += 1;
    else places.at(-1).teams.push({ id: p.teamId, logo: p.logo, name: names[p.teamId] ?? p.team.replace(/ Spoiler hidden$/, "") });
  }
  const top = Math.max(...places.map((p) => money(p.prize)));
  return (
    <section id="prizes" className="card reveal">
      <CardHead icon={<Trophy size={18} />} color="var(--orange)" title={top ? "Prizes" : "Placements"} />
      <ol className={`prizes${top ? "" : " unpaid"}`}>
        {places.map((p, i) => (
          <li key={p.place} style={{ "--tier": MEDALS[i], "--share": money(p.prize) / top }}>
            <span className="tier">{p.place}</span>
            {top > 0 && (
              <>
                <span className="prize-sum">
                  <b className="display">{p.prize}</b> {money(p.prize) > 0 && /[–-]/.test(p.place) && <small>each</small>}
                </span>
                <span className="prize-bar" />
              </>
            )}
            <span className="row wrapflex">
              {p.teams.map((t) => {
                const Tag = t.id ? Link : "span";
                return (
                  <Tag key={t.name} {...(t.id && { href: `/team/${t.id}`, prefetch: false })} className="chip">
                    <Orb src={t.logo} size={24} name={t.name} /> {t.name}
                  </Tag>
                );
              })}
              {p.open > 0 && <span className="small muted">{p.teams.length ? `${p.open} more to be decided` : "To be decided"}</span>}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

// Rosters: teams still in come first, by title odds. bracket: the one that decides the title, if it's there yet.
function Teams({ event, bracket }) {
  const out = (t) => !!bracket?.out.includes(t.id);
  const odds = (t) => bracket?.odds[t.id] ?? { title: 0, final: 0 };
  const teams = [...event.teams].sort((a, b) => out(a) - out(b) || odds(b).title - odds(a).title || odds(b).final - odds(a).final);
  const players = (t) => t.players.filter((p) => p.id);
  const announced = teams.some((t) => players(t).length);
  const cards = teams.map((t) => (
    <div key={t.id ?? t.name} className={`card roster${t.id ? " glow" : ""}`} data-out={out(t) ? "" : undefined}>
      <div className="row">
        <Orb src={t.logo} size={52} name={t.name} />
        <div className="grow">
          <h3>
            {t.id ? (
              <Link href={`/team/${t.id}`} prefetch={false} className="stretch">
                {t.name}
              </Link>
            ) : (
              t.name
            )}
          </h3>
          {t.note && <span className="small muted">{t.note}</span>}
        </div>
        {out(t) ? (
          <span className="chip" style={{ "--c": "var(--loss)" }}>
            Out
          </span>
        ) : (
          bracket?.odds[t.id] && (
            <span className="chip" style={{ "--c": "var(--yellow)" }} title="Chance to win the title">
              <Crown size={13} /> {pct(odds(t).title)}
            </span>
          )
        )}
      </div>
      {announced && (
        <div className="row wrapflex">
          {players(t).map((p) => (
            <Link key={p.id} href={`/player/${p.id}`} prefetch={false} className="chip above">
              <Flag cc={p.flag} /> {p.name}
            </Link>
          ))}
          {!players(t).length && <span className="small muted">Roster to be announced</span>}
        </div>
      )}
    </div>
  ));
  return (
    <section id="teams" className="stack reveal">
      <SectionHead
        title={`${teams.length} teams`}
        sub={!announced ? "Rosters to be announced." : bracket?.core ? "Teams still in come first, by their chance to win the title." : undefined}
      />
      <div className="grid g3">{cards.slice(0, SHOWN)}</div>
      {cards.length > SHOWN && (
        <details className="teams-more">
          <summary className="btn">Show the other {cards.length - SHOWN}</summary>
          <div className="grid g3">{cards.slice(SHOWN)}</div>
        </details>
      )}
    </section>
  );
}

const SHOWN = 16; // teams before the rest fold away

export default async function EventPage({ params }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [event, listed] = await Promise.all([getEvent(id).catch(() => undefined), getEventMatches(id).catch(() => null)]);
  if (event === undefined) {
    return (
      <Page>
        <Outage />
      </Page>
    );
  }
  if (!event) notFound();
  const matches = listed ?? [];
  const bracket = await getBracket(event).catch(() => null);
  const stage = stageOf(event);
  const upcoming = matches.filter((m) => !finished(m));
  const results = matches.filter(finished).reverse();
  const live = matches.filter(isLive).length;
  const facts = [
    [CalendarDays, "Dates", event.dates],
    [Coins, "Prize pool", event.prize],
    [MapPin, "Place", event.location],
  ].filter(([, , value]) => value);

  return (
    <Page>
      <Crumbs
        items={[
          ["Home", "/"],
          ["Tournaments", "/events"],
          [event.name, `/event/${id}`],
        ]}
      />
      <JsonLd data={eventLd(event, id)} />
      <section className="card mhero ehero">
        <div className="ehero-top">
          <Orb src={event.logo} size={110} alt={`${event.name} logo`} name={event.name} />
          <div>
            <div className="row wrapflex">
              {event.series && <span className="eyebrow">{event.series}</span>}
              {live > 0 && (
                <a href="#matches" className="chip" style={{ "--c": "var(--red)" }}>
                  <span className="live-dot" /> {live} live now
                </a>
              )}
              {upcoming.length > 0 && <AutoRefresh at={Date.now()} every={live ? 300 : revalidate} />}
            </div>
            <h1>{event.name}</h1>
            {event.desc && <p className="muted">{event.desc}</p>}
            <dl>
              {facts.map(([Icon, label, value]) => (
                <div key={label}>
                  <dt>
                    <Icon size={14} /> {label}
                  </dt>
                  <dd>
                    {label === "Place" && <Flag cc={event.flag} />} {value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          {bracket && <Favourite event={event} bracket={bracket} stage={stage} />}
        </div>
        <Stages event={event} matches={matches} />
      </section>

      <SubNav
        label="Event sections"
        items={[
          ...(event.brackets.length > 0 ? [["bracket", "Bracket"]] : []),
          ["format", "Format"],
          ["matches", "Matches"],
          ...(event.prizes.length > 0 ? [["prizes", "Prizes"]] : []),
          ...(event.teams.length > 0 ? [["teams", "Teams"]] : []),
        ]}
      />

      {bracket ? (
        <section id="bracket" className="card">
          <CardHead
            icon={<GitBranch size={18} />}
            title="Bracket"
            info="Where teams go after each match follows the standard layout for this bracket shape; teams VLR has already placed always win. Odds go by team ratings, and by bookmaker prices where a match has them, simulated over every match left."
          >
            <Link href="/pickem" className="chip" data-room="pickem" style={{ "--c": "var(--accent)" }}>
              <Target size={14} /> Pick&apos;em
            </Link>
          </CardHead>
          <Bracket eventId={event.id} eventName={event.name} stage={stage} {...bracket} />
        </section>
      ) : (
        event.brackets.length > 0 && (
          <section id="bracket" className="card stack" style={{ gap: 22 }}>
            <CardHead icon={<GitBranch size={18} />} title="Bracket" />
            {event.brackets.map((b, i) => (
              <PlainBracket key={i} bracket={b} />
            ))}
          </section>
        )
      )}

      <section id="format" className="card reveal">
        <CardHead
          icon={<Layers size={18} />}
          color="var(--mint)"
          title="Format"
          info="How the tournament runs: stages, group and bracket formats, and how teams advance."
        />
        <Suspense fallback={<div className="skeleton" style={{ height: 160 }} />}>
          <TournamentFormat event={event} />
        </Suspense>
      </section>

      <section id="matches" className="stack reveal">
        <SectionHead
          title={upcoming.length || !results.length ? "Up next" : "Results"}
          sub={
            upcoming.length
              ? "With our win probability from ratings and any posted prices; each match page has the full read."
              : results.length
                ? "No matches left to play."
                : undefined
          }
        />
        {upcoming.map((m) => (
          <MatchRow key={m.id} m={m} />
        ))}
        {!matches.length && <Empty>{listed ? "No matches announced yet." : "VLR isn't sending this tournament's matches right now."}</Empty>}
        {upcoming.length > 0 && results.length > 0 && <h3 className="day-label">Results</h3>}
        {results.slice(0, 16).map((m) => (
          <MatchRow key={m.id} m={m} />
        ))}
      </section>

      {event.prizes.length > 0 && <Prizes event={event} />}
      {event.teams.length > 0 && <Teams event={event} bracket={stage ? null : bracket} />}
    </Page>
  );
}
