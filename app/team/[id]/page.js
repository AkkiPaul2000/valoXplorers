import { notFound } from "next/navigation";
import { Map as MapIcon, Swords, TrendingUp, UserRoundCheck, Users } from "lucide-react";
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
  ROLE_META,
  SectionHead,
  SubNav,
  eloLine,
  longDate,
  pct,
  resultOf,
  shortDate,
  signed,
} from "@/components/ui";
import { CountUp, EloChart, Link, Tilt } from "@/components/widgets";
import { absolute, pageMeta } from "@/lib/site";

const MOST_MAPS = 40; // recentGames stops there
const SQUAD = 8; // the squad's list shows this many, the rest is folded away unless it's only one or two
const MONTHS = 25; // the dots of its calendar: two years, up to this month
const OLD = 300 * 86400000; // from this age on a result shows its year

const summary = (t) => {
  const names = t.players
    .filter((p) => !p.now)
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

  const roster = team.players.map((p) => toCard(p, assets)).sort((a, b) => !!a.now - !!b.now);
  const gone = roster.filter((p) => p.now).length;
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
          athlete: team.players.filter((p) => !p.now).map((p) => ({ "@type": "Person", name: p.name, url: absolute(`/player/${p.id}`) })),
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
          <SectionHead
            icon={<Users size={18} />}
            title={gone ? "The last lineup" : "The lineup"}
            sub={[
              `The five who played their last map, on ${longDate(series[0].date)}.`,
              series.length === 1
                ? "It's the only match we have of them."
                : team.together >= series.length
                  ? "It's the same five as in every match we have."
                  : team.together === 1
                    ? "They had another lineup in the match before."
                    : `They played the last ${team.together} matches together.`,
              gone > 0 && `${gone === roster.length ? "All" : gone} of them ${gone === 1 ? "has" : "have"} played for another team since.`,
            ]
              .filter(Boolean)
              .join(" ")}
          />
          <div className="pcards tfive">
            {roster.map((p, i) => (
              <div key={p.id}>
                <Tilt>
                  <PlayerCard p={p} eager={i < 2} />
                </Tilt>
                {p.now && (
                  <Link href={`/team/${p.now.id}`} prefetch={false} className="chip">
                    Now with {p.now.logo && <Logo src={p.now.logo} size={18} />} {p.now.name}
                  </Link>
                )}
              </div>
            ))}
          </div>
        </section>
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
                        {shortDate(s.date)}
                        {s.date < Date.now() - OLD && `, ${new Date(s.date).getUTCFullYear()}`}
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
                {p.now ? (
                  <Link href={`/team/${p.now.id}`} prefetch={false} className="row">
                    <Logo src={p.now.logo} size={22} /> <span className="ellipsis">{p.now.name}</span>
                  </Link>
                ) : p.today ? (
                  <span className="chip" style={{ "--c": "var(--win)" }}>
                    In the lineup
                  </span>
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
