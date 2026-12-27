import { notFound } from "next/navigation";
import { Map as MapIcon, Swords, TrendingUp, Users } from "lucide-react";
import { getGameAssets, getTeam, getTeamMatches, toCard } from "@/lib/data";
import { mapRecords } from "@/lib/model";
import { recentGames } from "@/lib/stats";
import {
  Agent,
  CardHead,
  Crumbs,
  Empty,
  Form,
  JsonLd,
  Logo,
  MapArt,
  Meter,
  Orb,
  Page,
  PlayerCard,
  SectionHead,
  eloLine,
  pct,
  resultOf,
  shortDate,
  signed,
} from "@/components/ui";
import { CountUp, EloChart, Link, Tilt } from "@/components/widgets";
import { absolute, pageMeta } from "@/lib/site";

const MOST_MAPS = 40; // recentGames stops there

const summary = (t) => {
  const names = t.players.map((p) => p.name).join(", ");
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
  const last10 = series.slice(0, 10);
  const won = last10.filter((s) => s.win).length;

  return (
    <Page>
      <Crumbs
        items={[
          ["Home", "/"],
          ["Rankings", "/rankings"],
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
          athlete: team.players.map((p) => ({ "@type": "Person", name: p.name, url: absolute(`/player/${p.id}`) })),
        }}
      />
      <section className="card mhero thero">
        <div className="row wrapflex" style={{ gap: 24 }}>
          <Orb src={team.logo} size={124} alt={`${team.name} logo`} name={team.name} />
          <div className="stack grow" style={{ gap: 8, minWidth: "min-content" }}>
            <span className="eyebrow">{team.region}</span>
            <h1>
              {team.name}
              {team.tag !== team.name && (
                <span className="muted" style={{ fontSize: "0.5em" }}>
                  {" "}
                  {team.tag}
                </span>
              )}
            </h1>
            <Form series={series} />
          </div>
          <div className="grid" style={{ gridTemplateColumns: "repeat(2, minmax(120px, 1fr))", gap: 10, flex: "1 1 280px" }}>
            <div className="stat-tile">
              <span className="tiny muted strong">{team.region || "Region"} rank</span>
              <b>{team.rank ? <CountUp to={team.rank} prefix="#" /> : "—"}</b>
            </div>
            <div className="stat-tile">
              <span className="tiny muted strong">Elo</span>
              <b className="hl">{team.rating || "—"}</b>
            </div>
            <div className="stat-tile">
              <span className="tiny muted strong">Elo, last 5</span>
              <b className={team.momentum > 0 ? "win" : team.momentum < 0 ? "loss" : undefined}>{rated.length ? signed(team.momentum) : "—"}</b>
            </div>
            <div className="stat-tile">
              <span className="tiny muted strong">Last {last10.length || 10} series</span>
              <b>{last10.length ? `${won}–${last10.length - won}` : "—"}</b>
            </div>
          </div>
        </div>
      </section>

      <section className="stack reveal">
        <SectionHead
          icon={<Users size={18} />}
          title="The lineup"
          sub={
            roster.length > 0 &&
            (team.together >= series.length
              ? "The five who played their last map, the same as in every match we have."
              : `The five who played their last map. ${team.together === 1 ? "That was their first match together." : `They have played the last ${team.together} matches together.`}`)
          }
        />
        {roster.length ? (
          <div className="pcards">
            {roster.map((p, i) => (
              <Tilt key={p.id}>
                <PlayerCard p={p} eager={i < 2} />
              </Tilt>
            ))}
          </div>
        ) : (
          <Empty>No lineup on record yet.</Empty>
        )}
      </section>

      <section className="card reveal">
        <CardHead
          icon={<TrendingUp size={18} />}
          color="var(--mint)"
          title="Elo journey"
          info="Our rating after every match in the last two years. Slide along the chart for each result."
        />
        {moments ? (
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
        ) : (
          <Empty>No rated matches yet.</Empty>
        )}
      </section>

      {games.length > 0 && <Rounds sides={record.sides} n={games.length} />}

      <div className="split" style={{ alignItems: "start" }}>
        <section className="stack reveal">
          <SectionHead
            icon={<MapIcon size={18} />}
            title="Where they win"
            sub={
              games.length > 1
                ? `${games.length === MOST_MAPS ? `The latest ${MOST_MAPS} maps` : `${games.length} maps in the last 120 days`}, a dot each, newest first, with the agents they used most.`
                : games.length === 1 && "One map in the last 120 days."
            }
          />
          {maps.length ? (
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
          ) : (
            <Empty>No maps in the last 120 days.</Empty>
          )}
        </section>

        <section className="stack reveal">
          <SectionHead icon={<Swords size={18} />} title="Recent series" sub="Newest first, with the score of every map." />
          <div className="card">
            {series.length ? (
              series.slice(0, 15).map((s) => (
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
                      </span>
                    </span>
                    <span className="tiny dim clamp2">{s.games.map((g) => `${g.map} ${g.rf}–${g.ra}`).join(" · ") || s.event}</span>
                  </span>
                </Link>
              ))
            ) : (
              <Empty>No completed series on record.</Empty>
            )}
          </div>
        </section>
      </div>
    </Page>
  );
}

const share = (won, lost) => (won + lost ? pct(won / (won + lost)) : "–");

// Where the rounds come from: attack, defence and the two pistol rounds of each map.
function Rounds({ sides: s, n }) {
  const tiles = [
    ["Attacking", s.aw, s.al],
    ["Defending", s.dw, s.dl],
    ["Pistol rounds", s.pw, s.pl],
  ];
  return (
    <section className="card reveal">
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
