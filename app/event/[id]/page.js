import { notFound } from "next/navigation";
import { CalendarDays, Check, Coins, ListOrdered, Star, Swords, Users } from "lucide-react";
import { getEvent, getUpdated, isLive } from "@/lib/data";
import { MatchRow, undecided } from "@/components/live";
import { Agent, CardHead, Crumbs, Empty, Face, JsonLd, Logo, Orb, Page, STATUS, SectionHead, SubNav, pct, shortDate, signed } from "@/components/ui";
import { AutoRefresh, Link } from "@/components/widgets";
import { COPY, absolute, pageMeta } from "@/lib/site";

// One sentence for search results and link previews.
const summary = (e) =>
  `${e.name} (${e.dates})${e.prize ? `, ${e.prize} prize pool` : ""}: schedule with win chances, results, standings, best players and rosters.`;

export async function generateMetadata({ params }) {
  const { id } = await params;
  const event = await getEvent(id);
  if (!event)
    return pageMeta({ title: "Valorant tournament", description: "Valorant tournament schedule and standings.", path: `/event/${id}`, noindex: true });
  return pageMeta({
    title: `${event.name}: schedule, results & standings`,
    description: summary(event),
    path: `/event/${id}`,
    image: `/event/${id}/opengraph-image`,
  });
}

const ymd = (t) => new Date(t).toISOString().slice(0, 10);

// The tournament as a SportsEvent for search engines: dates and teams.
const eventLd = (event, id) => ({
  "@context": "https://schema.org",
  "@type": "SportsEvent",
  name: event.name,
  description: summary(event),
  sport: "Valorant",
  url: absolute(`/event/${id}`),
  ...(event.logo && { image: event.logo }),
  startDate: ymd(event.start),
  endDate: ymd(event.end),
  eventStatus: "https://schema.org/EventScheduled",
  location: { "@type": "VirtualLocation", url: absolute(`/event/${id}`) },
  ...(event.teams.length && { competitor: event.teams.map((t) => ({ "@type": "SportsTeam", name: t.name, url: absolute(`/team/${t.id}`) })) }),
});

const finished = (m) => m.state === "final";

// Where the tournament stands: its stages in order, one dot per match on the day it's played.
function Stages({ stages }) {
  return (
    <ol className="flow">
      {stages.map((s, i) => {
        const played = s.matches.filter(finished).length;
        const days = [...Map.groupBy(s.matches, (m) => shortDate(m.time))];
        return (
          <li key={s.id} data-state={{ completed: "done", ongoing: "now" }[s.status]}>
            <div className="row">
              <span className="flow-step">{s.status === "completed" ? <Check size={17} aria-label="Done" /> : i + 1}</span>
              <div>
                <b>{s.name}</b>
                <div className="small muted">
                  {s.dates} · {played} of {s.matches.length} played
                </div>
              </div>
            </div>
            <div className="flow-days" role="img" aria-label={`One dot per match: ${played} of ${s.matches.length} played over ${days.length} days`}>
              {days.map(([day, list], d) => {
                const [month, date] = day.split(" ");
                return (
                  <span key={day}>
                    <span style={{ gridTemplateRows: `repeat(${Math.min(5, list.length)}, auto)` }}>
                      {list.map((m) => (
                        <i
                          key={m.id}
                          data-s={isLive(m) ? "live" : finished(m) ? "done" : undefined}
                          title={m.teams.map((t) => (t.score == null ? t.name : `${t.name} ${t.score}`)).join(" vs ")}
                        />
                      ))}
                    </span>
                    {/* Many days: the first and the last are named, the rest keep the line. */}
                    <small>{days.length > 14 && d && d < days.length - 1 ? "\u00a0" : d && days[d - 1][0].startsWith(month) ? date : day}</small>
                  </span>
                );
              })}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// The rest of a long list, behind a button.
const Rest = ({ n, children }) =>
  n > 0 && (
    <details className="rest">
      <summary className="btn">Show the other {n}</summary>
      {children}
    </details>
  );

function Standings({ stages }) {
  const groups = stages.flatMap((s) => s.groups.map((g) => ({ ...g, title: g.name || s.name, note: g.name && s.name })));
  return (
    <section id="standings" className="card reveal">
      <CardHead
        icon={<ListOrdered size={18} />}
        color="var(--mint)"
        title="Standings"
        info="Counted from the results: matches first, then the difference in maps, then in rounds. A tournament can have tie-breakers of its own, so its official order may differ."
      />
      <div className="grid g2">
        {groups.map((g) => (
          <div key={`${g.note} ${g.title}`} className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th colSpan={2}>
                    {g.title} {g.note && <span className="dim">· {g.note}</span>}
                  </th>
                  <th className="num">Matches</th>
                  <th className="num">Maps</th>
                  <th className="num">Rounds</th>
                </tr>
              </thead>
              <tbody>
                {g.rows.map((t, i) => (
                  <tr key={t.id}>
                    <td className="dim">{i + 1}</td>
                    <td>
                      <Link href={`/team/${t.id}`} prefetch={false} className="row">
                        <Logo src={t.logo} size={22} />
                        <b className="ellipsis">{t.name}</b>
                      </Link>
                    </td>
                    <td className="num strong">
                      {t.w}–{t.l}
                    </td>
                    <td className="num">{signed(t.maps)}</td>
                    <td className="num">{signed(t.rounds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </section>
  );
}

function Stars({ stars }) {
  return (
    <section id="players" className="card reveal">
      <CardHead
        icon={<Star size={18} />}
        color="var(--violet)"
        title="Best players here"
        info="By rating over this tournament's maps, among those who played at least a third as many rounds as whoever played the most."
      />
      {stars.map((p, i) => (
        <Link key={p.id} href={`/player/${p.id}`} prefetch={false} className="list-row star">
          <b className="display dim">{i + 1}</b>
          <Face agent={p.agents[0]?.agent} name={p.name} size={44} />
          <span className="grow">
            <b className="ellipsis">{p.name}</b>
            <small className="muted ellipsis">{p.teamName}</small>
          </span>
          <span className="row">
            {p.agents.slice(0, 3).map(({ agent }) => (
              <Agent key={agent} name={agent} size={26} />
            ))}
          </span>
          <span className="star-stats">
            {[
              ["Rating", p.rating.toFixed(2)],
              ["K:D", p.kd.toFixed(2)],
              ["ADR", p.adr.toFixed(0)],
              ["KAS", pct(p.kas)],
            ].map(([label, value]) => (
              <span key={label}>
                <small>{label}</small>
                <b className="display">{value}</b>
              </span>
            ))}
          </span>
        </Link>
      ))}
    </section>
  );
}

const SHOWN = 16; // results and teams before the rest folds away

// Everyone taking part, the highest-rated first, with the five who played last.
function Teams({ teams }) {
  const cards = teams
    .toSorted((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .map((t) => (
      <div key={t.id} className="card roster glow">
        <div className="row">
          <Orb src={t.logo} size={52} name={t.name} />
          <div className="grow">
            <h3>
              <Link href={`/team/${t.id}`} prefetch={false} className="stretch">
                {t.name}
              </Link>
            </h3>
            <span className="small muted">
              {[t.rating && `${t.rating}\u00a0Elo`, t.w + t.l > 0 && `${t.w}–${t.l}\u00a0here`].filter(Boolean).join("\u00a0· ") || "First matches ahead"}
            </span>
          </div>
        </div>
        <div className="row wrapflex">
          {t.players.map((p) => (
            <Link key={p.id} href={`/player/${p.id}`} prefetch={false} className="chip above">
              {p.name}
            </Link>
          ))}
          {!t.players.length && <span className="small muted">No lineup on record yet</span>}
        </div>
      </div>
    ));
  return (
    <section id="teams" className="stack reveal">
      <SectionHead title={`${teams.length} teams`} sub="The highest-rated first, each with the five who played its last map." />
      <div className="grid g3">{cards.slice(0, SHOWN)}</div>
      <Rest n={cards.length - SHOWN}>
        <div className="grid g3">{cards.slice(SHOWN)}</div>
      </Rest>
    </section>
  );
}

export default async function EventPage({ params }) {
  const { id } = await params;
  const event = await getEvent(id);
  if (!event) notFound();
  const { stages, teams, stars } = event;
  const matches = stages.flatMap((s) => s.matches).sort((a, b) => a.time - b.time);
  const left = matches.filter((m) => !finished(m) && !undecided(m));
  const open = matches.filter(undecided);
  const results = matches.filter(finished).reverse();
  const live = matches.filter(isLive).length;
  const grouped = stages.some((s) => s.groups.length);
  const row = (m) => <MatchRow key={m.id} m={m} />;
  const facts = [
    [CalendarDays, "Dates", event.dates],
    [Coins, "Prize pool", event.prize],
    [Users, "Teams", teams.length],
    [Swords, "Matches played", `${results.length} of ${matches.length}`],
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
              {live > 0 ? (
                <a href="#matches" className="chip" style={{ "--c": "var(--red)" }}>
                  <span className="live-dot" /> {live} {COPY ? "started" : "live now"}
                </a>
              ) : (
                <span className="chip" style={{ "--c": STATUS[event.status].color }}>
                  {STATUS[event.status].label}
                </span>
              )}
              {event.status !== "completed" && <AutoRefresh at={await getUpdated()} />}
            </div>
            <h1>{event.name}</h1>
            <dl>
              {facts.map(([Icon, label, value]) => (
                <div key={label}>
                  <dt>
                    <Icon size={14} /> {label}
                  </dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        {matches.length > 0 && <Stages stages={stages} />}
      </section>

      <SubNav
        label="Tournament sections"
        items={[
          ["matches", left.length || !results.length ? "Matches" : "Results"],
          ...(grouped ? [["standings", "Standings"]] : []),
          ...(stars.length ? [["players", "Players"]] : []),
          ...(teams.length ? [["teams", "Teams"]] : []),
        ]}
      />

      <section id="matches" className="stack reveal">
        <SectionHead
          title={left.length || !results.length ? "Up next" : "Results"}
          sub={left.length > 0 && "With our win chance from ratings, lineups and past meetings. Each match page has the full read."}
        />
        {left.slice(0, SHOWN).map(row)}
        <Rest n={left.length - SHOWN}>{left.slice(SHOWN).map(row)}</Rest>
        {open.length > 0 && (
          <Empty>
            {open.length === 1 ? "One" : open.length} {left.length || results.length ? "more " : ""}
            {open.length === 1 ? "match is" : "matches are"} planned from {shortDate(open[0].time)} on, and will show here once a team is known.
          </Empty>
        )}
        {!matches.length && <Empty>No matches announced yet.</Empty>}
        {left.length > 0 && results.length > 0 && <h3 className="day-label">Results</h3>}
        {results.slice(0, SHOWN).map(row)}
        <Rest n={results.length - SHOWN}>{results.slice(SHOWN).map(row)}</Rest>
      </section>

      {grouped && <Standings stages={stages} />}
      {stars.length > 0 && <Stars stars={stars} />}
      {teams.length > 0 && <Teams teams={teams} />}
    </Page>
  );
}
