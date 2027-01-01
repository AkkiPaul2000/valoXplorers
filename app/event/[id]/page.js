import { notFound } from "next/navigation";
import { CalendarDays, Check, Coins, ListOrdered, Star, Swords, Trophy, Users } from "lucide-react";
import { getEvent, getPlayer, getPlayers, getUpdated, isLive } from "@/lib/data";
import { MatchRow, undecided } from "@/components/live";
import {
  Agent,
  CardHead,
  Crumbs,
  Empty,
  Face,
  JsonLd,
  Logo,
  Orb,
  Page,
  ROLE_META,
  STATUS,
  SectionHead,
  SubNav,
  pct,
  shortDate,
  signed,
} from "@/components/ui";
import { AutoRefresh, Link } from "@/components/widgets";
import { primaryRole } from "@/lib/model";
import { COPY, absolute, pageMeta } from "@/lib/site";

// One sentence for search results and link previews.
const summary = (e) =>
  `${e.name} (${e.dates})${e.prize ? `, ${e.prize} prize pool` : ""}: ${
    e.field ? "the likely teams, who plays for them, and the schedule" : "schedule with win chances, results, standings, best players and rosters"
  }.`;

export async function generateMetadata({ params }) {
  const { id } = await params;
  const event = await getEvent(id);
  if (!event)
    return pageMeta({ title: "Valorant tournament", description: "Valorant tournament schedule and standings.", path: `/event/${id}`, noindex: true });
  return pageMeta({
    title: `${event.name}: ${event.field ? "likely teams, players & schedule" : "schedule, results & standings"}`,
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
        const many = days.length > 14;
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
                    <small>{many && d && d < days.length - 1 ? "\u00a0" : d && days[many ? 0 : d - 1][0].startsWith(month) ? date : day}</small>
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
      <div className="grid event-tables">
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
        <Link
          key={p.id}
          href={`/player/${p.id}`}
          prefetch={false}
          className="list-row star"
          style={{ "--c": (ROLE_META[primaryRole(p.agents)] ?? ROLE_META.Unknown).color }}
        >
          <b className="display dim">{i + 1}</b>
          <Face id={p.id} size={48} />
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

// The players with their roles: from the 90 days up to a tournament's end or, with too few rounds in those, from when they last played.
// None for someone in their first match, while it's live.
async function withRoles(teams, end) {
  const table = await getPlayers(end + 864e5);
  const role = async ({ id }) => (table.find((p) => p.id === id) ?? (await getPlayer(id))?.card)?.role;
  const full = async (t) => ({ ...t, players: await Promise.all(t.players.map(async (p) => ({ ...p, role: await role(p) }))) });
  return Promise.all(teams.map(full));
}

// A row of players: a photo or an avatar, their name and the sign of their role. A dashed place is for someone still to come, and someone GRID
// has no match of has no page.
const Five = ({ players, open = 0 }) => (
  <div className="roster-five">
    {players.map((p) => {
      const { color, Icon } = ROLE_META[p.role] ?? ROLE_META.Unknown;
      const Box = p.id ? Link : "div";
      return (
        <Box key={p.id ?? p.name} {...(p.id && { href: `/player/${p.id}`, prefetch: false })} className="above" style={{ "--c": color, "--n": p.name.length }}>
          <Face id={p.id} size={64} />
          <b>{p.name}</b>
          <Icon size={20} className="ink" aria-label={p.role} />
        </Box>
      );
    })}
    {Array.from({ length: open }, (_, i) => (
      <i key={i} />
    ))}
  </div>
);

// A team with its players: who played its last map here or, before the teams are out (t.why), who's in it today.
function Roster({ t }) {
  const players = t.players.filter((p) => !p.sub);
  const open = t.why ? 5 - players.length : 0;
  return (
    <div className={`card roster${t.id ? " glow" : ""}${t.why ? " event-tbd" : ""}`}>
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
          {t.via ? (
            <Link href={`/event/${t.via}`} prefetch={false} className="small inline-link above">
              {t.why}
            </Link>
          ) : (
            <span className="small muted">{t.why ?? (t.w + t.l > 0 ? `${t.w}–${t.l} here` : "First matches ahead")}</span>
          )}
        </div>
        <div className="right">
          {t.rating && (
            <span className="tiny muted">
              <b className="display">{t.rating}</b> Elo
            </span>
          )}
          <span className="tiny muted">{t.rank ? `#${t.rank} in ${t.region}` : t.region}</span>
        </div>
      </div>
      {(players.length > 0 || t.why) && <Five players={players} open={open} />}
      {!players.length ? (
        <p className="tiny muted">No lineup yet that we know of</p>
      ) : (
        open > 0 && <p className="tiny muted">{open > 1 ? `The other ${open} aren't` : "The fifth isn't"} known yet</p>
      )}
    </div>
  );
}

// Everyone taking part, the highest-rated first. field: until the teams are out, who's likely to (lib/stats.js).
function Teams({ teams, field }) {
  const cards = teams.toSorted((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).map((t) => <Roster key={t.id ?? t.name} t={t} />);
  return (
    <section id="teams" className="stack reveal">
      <SectionHead
        eyebrow={field && "Our reading, not an announcement"}
        title={field ? "Likely teams" : `${teams.length} teams`}
        sub={[
          field
            ? "The schedule doesn't name the teams yet. Why we expect each one is under its name. The players are who's in it today: from its last match, and as announced since."
            : "The highest-rated first, each with the five who played its last map.",
          teams.some((t) => t.rating && !t.rank) && "Only teams with a match in the last 120 days have a rank.",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <span className="event-key">
          {["Duelist", "Initiator", "Controller", "Sentinel"].map((role) => {
            const { color, Icon } = ROLE_META[role];
            return (
              <span key={role} className="ink" style={{ "--c": color }}>
                <Icon size={15} /> {role}
              </span>
            );
          })}
        </span>
      </SectionHead>
      <div className="grid rosters">
        {cards.slice(0, SHOWN)}
        {field?.open > 0 && (
          <p className="card roster roster-open event-tbd small">
            <b className="display">{field.open}</b> {field.open > 1 ? "places are" : "place is"} still open
          </p>
        )}
      </div>
      <Rest n={cards.length - SHOWN}>
        <div className="grid rosters">{cards.slice(SHOWN)}</div>
      </Rest>
    </section>
  );
}

// Who won it, with the five who did. A qualifier can have more than one winner.
function Won({ won, teams }) {
  const five = won.length === 1 && teams.find((t) => t.id === won[0].id)?.players;
  return (
    <div className="ehero-won">
      <span className="row strong">
        <Trophy size={18} /> {won.length > 1 ? "Came through" : "Won by"}
      </span>
      <div className="row wrapflex">
        {won.map((t) => (
          <Link key={t.id} href={`/team/${t.id}`} prefetch={false} className="row">
            <Orb src={t.logo} size={56} name={t.name} />
            <b className="display">{t.name}</b>
          </Link>
        ))}
      </div>
      {five?.length > 0 && <Five players={five} />}
    </div>
  );
}

export default async function EventPage({ params }) {
  const { id } = await params;
  const event = await getEvent(id);
  if (!event) notFound();
  const { stages, stars, field, won } = event;
  const teams = await withRoles(field?.teams ?? event.teams, event.end);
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
    [Users, "Teams", field ? `${teams.length} likely` : teams.length],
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
        {won.length > 0 && <Won won={won} teams={teams} />}
        {matches.length > 0 && <Stages stages={stages} />}
      </section>

      <SubNav
        label="Tournament sections"
        items={[
          ...(field ? [["teams", "Likely teams"]] : []),
          ["matches", left.length || !results.length ? "Matches" : "Results"],
          ...(grouped ? [["standings", "Standings"]] : []),
          ...(stars.length ? [["players", "Players"]] : []),
          ...(teams.length && !field ? [["teams", "Teams"]] : []),
        ]}
      />

      {field && <Teams teams={teams} field={field} />}

      <section id="matches" className="stack reveal">
        <SectionHead
          title={left.length || !results.length ? "Up next" : "Results"}
          sub={left.length > 0 && "With our win chance from ratings, lineups and past meetings. Each match page has the full read."}
        />
        {left.slice(0, SHOWN).map(row)}
        <Rest n={left.length - SHOWN}>{left.slice(SHOWN).map(row)}</Rest>
        {open.length > 0 && (
          <p className="card event-tbd small muted">
            {open.length === 1 ? "One" : open.length} {left.length || results.length ? "more " : ""}
            {open.length === 1 ? "match is" : "matches are"} planned from {shortDate(open[0].time)} on, and will show here once a team is known.
          </p>
        )}
        {!matches.length && <Empty>No matches announced yet.</Empty>}
        {left.length > 0 && results.length > 0 && <h3 className="day-label">Results</h3>}
        {results.slice(0, SHOWN).map(row)}
        <Rest n={results.length - SHOWN}>{results.slice(SHOWN).map(row)}</Rest>
      </section>

      {grouped && <Standings stages={stages} />}
      {stars.length > 0 && <Stars stars={stars} />}
      {teams.length > 0 && !field && <Teams teams={teams} />}
    </Page>
  );
}
