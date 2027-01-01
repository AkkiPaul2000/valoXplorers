import { notFound } from "next/navigation";
import { Map as MapIcon, Newspaper, Swords, TrendingUp, UserRoundCheck, UserRoundMinus, Users } from "lucide-react";
import { getGameAssets, getTeam, getTeamMatches, toCard } from "@/lib/data";
import { mapRecords } from "@/lib/model";
import { recentGames } from "@/lib/stats";
import { month } from "@/lib/teams";
import {
  Agent,
  CardHead,
  Crumbs,
  Empty,
  Face,
  Form,
  JsonLd,
  Logo,
  MapArt,
  Meter,
  Orb,
  Page,
  PlayerCard,
  PlayerLink,
  ROLE_META,
  Said,
  SectionHead,
  Source,
  SubNav,
  TeamLink,
  eloLine,
  longDate,
  pct,
  resultOf,
  shortDate,
  signed,
  when,
} from "@/components/ui";
import { CountUp, EloChart, Link, Tilt } from "@/components/widgets";
import { absolute, pageMeta } from "@/lib/site";

const MOST_MAPS = 40; // recentGames stops there
const SQUAD = 8; // the squad's list shows this many, the rest is folded away unless it's only one or two
const MONTHS = 25; // the dots of its calendar: two years, up to this month

const today = (t) => t.players.filter((p) => !p.exit); // nobody, when the page shows the last five instead
const summary = (t) => {
  const names = today(t)
    .map((p) => p.name)
    .join(", ");
  return `${t.name}${t.tag !== t.name ? ` (${t.tag})` : ""}${t.rank ? `, #${t.rank} in ${t.region}` : ""}${t.rating ? ` at ${t.rating} Elo` : ""}: Valorant roster${names && ` (${names})`}, recent results, map pool and Elo history.`;
};

export async function generateMetadata({ params }) {
  const { id } = await params;
  const team = await getTeam(id);
  if (!team) return pageMeta({ title: "Valorant team", description: "Valorant team roster, results and stats.", path: `/team/${id}`, noindex: true });
  return pageMeta({
    title: `${team.name} Valorant roster, stats & results`,
    description: summary(team),
    path: `/team/${id}`,
    image: `/team/${id}/opengraph-image`,
  });
}

export default async function TeamPage({ params }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [team, series, assets] = await Promise.all([getTeam(id), getTeamMatches(id), getGameAssets()]);
  if (!team) notFound();

  const roster = team.players.map((p) => toCard(p, assets));
  const games = recentGames(series.map((s) => ({ ...s, games: s.games.map((g) => ({ ...g, matchId: s.id, opponent: s.opponent })) })));
  const record = mapRecords(games);
  const maps = Object.values(record.maps).sort((a, b) => b.w + b.l - (a.w + a.l));
  const rated = team.history;
  // The matches that shaped the rating: where it peaked, and what moved it most.
  const after = (h) => h.rating + h.delta;
  const most = (score) => rated.reduce((a, b) => (score(b) > score(a) ? b : a), rated[0]);
  const moments =
    rated.length > 1 &&
    [
      ["Highest point", most(after), after],
      ["Biggest gain", most((h) => h.delta), (h) => h.delta > 0 && signed(h.delta)],
      ["Biggest drop", most((h) => -h.delta), (h) => h.delta < 0 && signed(h.delta)],
    ].filter(([, h, value]) => value(h));
  const about = [team.region, team.tag !== team.name && team.tag].filter(Boolean);
  const last10 = series.slice(0, 10);
  const won = last10.filter((s) => s.win).length;
  const run = Math.abs(team.streak);
  const open = team.squad.length > SQUAD + 2 ? SQUAD : SQUAD + 2;
  const sections = [
    ["lineup", "Lineup", roster.length],
    ["news", "News & rumours", team.news.length],
    ["left", "Departures", team.left.length],
    ["squad", "Squad", team.squad.length],
    ["elo", "Elo", moments],
    ["rounds", "Rounds", games.length],
    ["maps", "Maps", maps.length],
    ["results", "Results", series.length],
  ].filter(([, , there]) => there);

  return (
    <Page>
      <Crumbs
        items={[
          ["Home", "/"],
          ["Teams", "/teams"],
          [team.name, `/team/${id}`],
        ]}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "SportsTeam",
          name: team.name,
          alternateName: team.tag,
          description: summary(team),
          sport: "Valorant",
          url: absolute(`/team/${id}`),
          ...(team.logo && { logo: team.logo }),
          athlete: today(team).map((p) => ({ "@type": "Person", name: p.name, ...(p.id && { url: absolute(`/player/${p.id}`) }) })),
        }}
      />
      <section className="card mhero thero">
        <div className="row wrapflex" style={{ gap: 24 }}>
          <Orb src={team.logo} size={124} alt={`${team.name} logo`} name={team.name} />
          <div className="stack grow" style={{ gap: 10, minWidth: "min-content", flexGrow: 5 }}>
            {about.length > 0 && <span className="eyebrow">{about.join(" · ")}</span>}
            <h1>{team.name}</h1>
            <Form series={series} />
          </div>
          {series.length > 0 && (
            <div className="grid" style={{ gridTemplateColumns: "repeat(2, minmax(120px, 1fr))", gap: 10, flex: "1 1 380px" }}>
              <Fact label={`${team.region} rank`} note={team.rank ? "by our rating" : `no match since ${month(series[0].date)}`}>
                {team.rank ? <CountUp to={team.rank} prefix="#" /> : "–"}
              </Fact>
              <Fact label="Elo, our rating" note={`${signed(team.momentum)} in the last ${series.length > 1 ? Math.min(series.length, 5) : "match"}`}>
                <span className="hl">{team.rating}</span>
              </Fact>
              <Fact label="Win rate, 12 months" note={team.share == null ? "no match in that time" : `${team.w} won, ${team.l} lost`}>
                {team.share == null ? "–" : pct(team.share)}
              </Fact>
              <Fact label="Current run" note={series.length > 1 ? `${won} of the last ${last10.length} won` : "their only match"}>
                <span className={team.streak > 0 ? "win" : "loss"}>
                  {run} {team.streak > 0 ? "win" : "loss"}
                  {run > 1 && (team.streak > 0 ? "s" : "es")}
                </span>
              </Fact>
            </div>
          )}
        </div>
      </section>

      {sections.length > 2 && <SubNav label="Team sections" items={sections} />}
      {!roster.length && (
        <Empty>
          {series.length
            ? "The data of their last match doesn't say who played it."
            : "We have no finished match of theirs yet. Their players, results and rating show up here after the first one."}
        </Empty>
      )}

      {roster.length > 0 && (
        <section id="lineup" className="stack reveal">
          <SectionHead icon={<Users size={18} />} title={roster[0].exit ? "The last lineup" : "The lineup"} sub={lineupNote(team, series)} />
          <div className="pcards tfive">
            {roster.map((p, i) => (
              <div key={p.id ?? p.name}>
                <Tilt>
                  <PlayerCard p={p} eager={i < 2} />
                </Tilt>
                {p.said && (
                  <TeamLink t={p.from ?? {}} className="chip" key="from">
                    {p.sub ? "Substitute" : "New"}
                    {p.from && <>, from {p.from.logo && <Logo src={p.from.logo} size={18} />} {p.from.name}</>}
                  </TeamLink>
                )}
                {p.exit && <Exit exit={p.exit} className="chip" />}
              </div>
            ))}
          </div>
        </section>
      )}

      {(team.left.length > 0 || team.news.length > 0) && (
        <div className={team.left.length && team.news.length ? "split tnews" : "stack"}>
          {team.news.length > 0 && (
            <section id="news" className="card reveal">
              <CardHead
                icon={<Newspaper size={18} />}
                color="var(--accent)"
                title="News and rumours"
                info="What the team and its people have said, with a link to where. A rumour is what others report and the team hasn't confirmed: it doesn't change the lineup above."
              />
              <Said list={team.news} at={id} />
            </section>
          )}
          {team.left.length > 0 && (
            <section id="left" className="card reveal">
              <CardHead
                icon={<UserRoundMinus size={18} />}
                color="var(--loss)"
                title="Departures"
                info="Since the team's last match, or in the last 120 days: what has been announced, and who has turned up in another lineup."
              />
              {team.left.map((p) => (
                <div key={p.id ?? p.name} className="list-row">
                  <Face id={p.id} size={56} className="tface" />
                  <span className="grow">
                    <PlayerLink p={p} />
                    <small className="muted">
                      {when(p.t)}
                      {(p.gone ?? p.next.said) && (
                        <>
                          {" "}
                          · <Source a={p.gone ?? p.next.said} />
                        </>
                      )}
                    </small>
                  </span>
                  <Exit exit={p} className="small" />
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {team.squad.length > 0 && (
        <section id="squad" className="stack reveal">
          <SectionHead
            icon={<UserRoundCheck size={18} />}
            title="Everyone who has played for them"
            sub={
              <>
                {team.squad.length} players in the {series.length === 1 ? "one match" : `${series.length} matches`} we have of the last two years. The numbers
                count only what they played for {team.name}; an average rating is 1.00.
              </>
            }
          />
          <div className="card">
            <Squad people={team.squad.slice(0, open)} />
            {team.squad.length > open && (
              <details className="rest">
                <summary className="btn">Show the other {team.squad.length - open}</summary>
                <Squad people={team.squad.slice(open)} />
              </details>
            )}
          </div>
        </section>
      )}

      {moments && (
        <section id="elo" className="card reveal">
          <CardHead
            icon={<TrendingUp size={18} />}
            color="var(--mint)"
            title="Elo journey"
            info="Our rating after every match in the last two years. Slide along the chart for each result."
          />
          <div className="split">
            <EloChart series={[eloLine(team, "var(--t1)")]} />
            <div className="moments">
              {moments.map(([label, h, value]) => (
                <Link key={label} href={`/match/${h.matchId}`} prefetch={false} className="list-row">
                  <span className="grow">
                    <span className="tiny muted strong">{label}</span>
                    <b className="ellipsis">
                      {h.win ? "Beat" : "Lost to"} {h.opponent}
                    </b>
                    <span className="tiny dim ellipsis">
                      {shortDate(h.date)}, {new Date(h.date).getUTCFullYear()} · {h.event}
                    </span>
                  </span>
                  <b className="display">{value(h)}</b>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {games.length > 0 && <Rounds sides={record.sides} n={games.length} />}

      {series.length > 0 && (
        <div className={maps.length ? "split" : "stack"} style={{ alignItems: "start" }}>
          {maps.length > 0 && (
            <section id="maps" className="stack reveal">
              <SectionHead
                icon={<MapIcon size={18} />}
                title="Where they win"
                sub={
                  games.length > 1
                    ? `${games.length === MOST_MAPS ? `The latest ${MOST_MAPS} maps` : `${games.length} maps in the last 120 days`}, a dot each, newest first, with the agents they used most.`
                    : "One map in the last 120 days."
                }
              />
              <div className="grid g3">
                {maps.map((m) => {
                  const comp = Object.values(m.comps).sort((a, b) => b.n - a.n)[0];
                  const winRate = m.w / (m.w + m.l);
                  return (
                    <div key={m.map} className="maptile pool">
                      <MapArt src={assets.maps[m.map]?.splash} />
                      <div className="row between">
                        <h3>{m.map}</h3>
                        <span className="chip" style={{ "--c": winRate >= 0.5 ? "var(--win)" : "var(--loss)" }}>
                          {m.w}–{m.l} · {pct(winRate)}
                        </span>
                      </div>
                      <Form series={games.filter((g) => g.map === m.map)} n={games.length} />
                      <span className="tiny muted">
                        {pct(m.rf / (m.rf + m.ra))} of rounds won: {share(m.sides.aw, m.sides.al)} attacking, {share(m.sides.dw, m.sides.dl)} defending
                      </span>
                      {comp && (
                        <span className="row" style={{ gap: 4 }}>
                          {comp.agents.map((ag) => (
                            <Agent key={ag} name={ag} size={28} />
                          ))}
                          <span className="tiny muted" style={{ marginLeft: 4 }}>
                            {comp.n}× · {comp.w}–{comp.n - comp.w}
                          </span>
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section id="results" className="stack reveal">
            <SectionHead icon={<Swords size={18} />} title="Recent results" sub="Newest first, with the score of every map." />
            <div className={maps.length || series.length < 6 ? "card" : "card tresults"}>
              {series.slice(0, 15).map((s) => (
                <Link key={s.id} href={`/match/${s.id}`} prefetch={false} className="list-row">
                  <b className={`display ${resultOf(s)[1]}`} style={{ width: 36 }}>
                    {s.rf}–{s.ra}
                  </b>
                  <Logo src={s.oppLogo} size={26} />
                  <span className="grow">
                    <span className="row between">
                      <b className="ellipsis">{s.opponent}</b>
                      <span className="tiny dim" style={{ flexShrink: 0 }}>
                        {when(s.date)}
                      </span>
                    </span>
                    <span className="tiny dim clamp2">{s.games.map((g) => `${g.map} ${g.rf}–${g.ra}`).join(" · ") || s.event}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      )}
    </Page>
  );
}

const share = (won, lost) => (won + lost ? pct(won / (won + lost)) : "–");

// Who the cards are: the five of the last map, or what has been announced since.
function lineupNote({ name, players, together }, [last, ...before]) {
  const day = last && `on ${longDate(last.date)}`;
  if (players[0].exit) return `The five who played their last map, ${day}. None of them is in the lineup any more.`;
  const fresh = players.filter((p) => p.said).length;
  const open = 5 - players.filter((p) => !p.sub).length;
  const still = open > 0 && ` Who takes the ${open > 1 ? `other ${open} places` : "fifth place"} isn't known yet.`;
  if (fresh)
    return `As announced${day ? ` since their last match, ${day}` : ""}: ${fresh} of the ${players.length} ${fresh > 1 ? "haven't" : "hasn't"} played for ${name} yet.${still || ""}`;
  if (open > 0) return `Who's left of the five who played their last map, ${day}.${still}`;
  const same = !before.length
    ? "It's the only match we have of them."
    : together > before.length
      ? "It's the same five as in every match we have."
      : together === 1
        ? "They had another lineup in the match before."
        : `They played the last ${together} matches together.`;
  return `The five who played their last map, ${day}. ${same}`;
}

// Where someone is who isn't in the lineup any more.
const Exit = ({ exit: { t, to, gone }, className }) =>
  to ? (
    <TeamLink t={to} className={className}>
      Now with {to.logo && <Logo src={to.logo} size={18} />} {to.name}
    </TeamLink>
  ) : (
    <span className={className}>{gone?.note ? gone.note[0].toUpperCase() + gone.note.slice(1) : `Left ${when(t)}`}</span>
  );

const Fact = ({ label, note, children }) => (
  <div className="stat-tile">
    <span className="tiny muted strong">{label}</span>
    <b>{children}</b>
    <span className="tiny muted">{note}</span>
  </div>
);

// Who has played for the team, with a dot for each month, lit from their first match there to their last. On a phone every row is a block
// of its own, with the head's words beside the numbers (app/styles/teams.css).
function Squad({ people }) {
  const months = (t) => new Date(t).getUTCFullYear() * 12 + new Date(t).getUTCMonth();
  const first = months(Date.now()) - MONTHS + 1;
  return (
    <table className="squad" style={{ "--n": MONTHS }}>
      <thead>
        <tr>
          <th>Player</th>
          <th>First to last match</th>
          <th>Maps</th>
          <th>Won–lost</th>
          <th>Rating</th>
          <th>Agents</th>
          <th>Since then</th>
        </tr>
      </thead>
      <tbody>
        {people.map((p) => {
          const { color, Icon } = ROLE_META[p.role] ?? ROLE_META.Unknown;
          const [from, to] = [month(p.from), month(p.to)];
          return (
            <tr key={p.id} style={{ "--c": color, "--from": Math.max(0, months(p.from) - first), "--to": months(p.to) - first + 1 }}>
              <td>
                <Link href={`/player/${p.id}`} prefetch={false} className="row">
                  <Face id={p.id} size={48} />
                  <span className="grow">
                    <b className="ellipsis">{p.name}</b>
                    <small className="ink">
                      <Icon size={12} /> {p.role}
                    </small>
                  </span>
                </Link>
              </td>
              <td>{from === to ? from : `${from} – ${to}`}</td>
              <td data-label="Maps">{p.maps}</td>
              <td data-label="Won–lost">
                {p.w}–{p.l}
              </td>
              <td data-label="Rating">{p.rating?.toFixed(2) ?? "–"}</td>
              <td data-label="Agents">
                <span>
                  {p.agents.slice(0, 3).map((a) => (
                    <Agent key={a.agent} name={a.agent} size={26} title={`${a.agent} · ${a.pct}% of maps`} />
                  ))}
                </span>
              </td>
              <td>
                {p.exit?.to ? (
                  <TeamLink t={p.exit.to} className="row">
                    <Logo src={p.exit.to.logo} size={22} /> <span className="ellipsis">{p.exit.to.name}</span>
                  </TeamLink>
                ) : p.today ? (
                  <span className="chip" style={{ "--c": "var(--win)" }}>
                    In the lineup
                  </span>
                ) : p.exit ? (
                  <Exit exit={p.exit} className="muted" />
                ) : (
                  <span className="dim">No match since</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// Where the rounds come from: attack, defence and the two pistol rounds of each map.
function Rounds({ sides: s, n }) {
  const tiles = [
    ["Attacking", s.aw, s.al],
    ["Defending", s.dw, s.dl],
    ["Pistol rounds", s.pw, s.pl],
  ];
  return (
    <section id="rounds" className="card reveal">
      <CardHead
        icon={<Swords size={18} />}
        color="var(--orange)"
        title="Round by round"
        info="Rounds won on each side of the map, and the first round of each half, where both teams start with pistols."
      />
      <div className="grid g3">
        {tiles.map(([label, won, lost]) => (
          <div key={label} className="stat-tile">
            <span className="tiny muted strong">{label}</span>
            <b>{share(won, lost)}</b>
            <Meter value={(100 * won) / (won + lost || 1)} color="var(--t1)" />
            <span className="tiny dim">
              {won} won, {lost} lost
            </span>
          </div>
        ))}
      </div>
      <p className="small muted" style={{ marginTop: 12 }}>
        From {n === 1 ? "one map" : `${n} maps`} in the last 120 days.
      </p>
    </section>
  );
}
