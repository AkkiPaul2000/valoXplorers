import { Link } from "@/components/widgets";
import { notFound } from "next/navigation";
import { Map as MapIcon, Swords, TrendingUp, Users } from "lucide-react";
import { getGameAssets, getPlayers, getTeam, getTeamMatches, noAssets, recentGames, toCard } from "@/lib/data";
import { mapRecords, momentum } from "@/lib/model";
import {
  Agent,
  CardHead,
  Crumbs,
  Empty,
  Form,
  JsonLd,
  Logo,
  MapArt,
  Orb,
  Outage,
  Page,
  PlayerCard,
  SectionHead,
  eloLine,
  pct,
  resultOf,
  shortDate,
  signed,
} from "@/components/ui";
import { absolute, pageMeta } from "@/lib/site";
import { CountUp, EloChart, Tilt } from "@/components/widgets";

const MOST_MAPS = 40; // recentGames stops there

export const revalidate = 1800;
export const generateStaticParams = async () => [];

const summary = (t) => {
  const names = t.players.map((p) => p.name).join(", ");
  return `${t.name}${t.tag !== t.name ? ` (${t.tag})` : ""}${t.rank ? `, #${t.rank} in ${t.region}` : ""}${t.rating ? ` at ${t.rating} Elo` : ""}: Valorant roster${names && ` (${names})`}, recent results, map pool and Elo history.`;
};

export async function generateMetadata({ params }) {
  const { id } = await params;
  const team = await getTeam(id).catch(() => undefined);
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
  const [team, listed, players, assets] = await Promise.all([
    getTeam(id).catch(() => undefined),
    getTeamMatches(id).catch(() => null),
    getPlayers().catch(() => []),
    getGameAssets().catch(() => noAssets),
  ]);
  if (team === undefined) {
    return (
      <Page>
        <Outage />
      </Page>
    );
  }
  if (!team) notFound();

  const series = listed ?? [];
  const silent = !listed && <Empty>VLR isn&apos;t sending this team&apos;s matches right now.</Empty>;
  const byId = new Map(players.map((p) => [p.id, p]));
  const roster = team.players.map((p) =>
    toCard({ role: "Unknown", agents: [], ...byId.get(p.id), id: p.id, name: p.name, team: team.tag, photo: p.photo }, assets, {
      [p.id]: { teamName: team.name, teamLogo: team.logo },
    }),
  );
  const games = recentGames(series.map((s) => ({ games: s.games.map((g) => ({ ...g, matchId: s.id, opponent: s.opponent })) })));
  const maps = Object.values(mapRecords(games).maps).sort((a, b) => b.w + b.l - (a.w + a.l));
  const mom = momentum(team.history);
  const rated = team.history.filter((h) => h.rating); // a new lineup's first matches have no Elo on VLR
  const elo = eloLine({ ...team, history: rated }, "var(--t1)");
  // The matches that shaped the rating: where it peaked, and what moved it most.
  const after = (h) => elo.points[rated.indexOf(h)].v;
  const most = (score) => rated.reduce((a, b) => (score(b) > score(a) ? b : a), rated[0]);
  const moments =
    rated.length > 1 &&
    [
      ["Highest point", most(after), after],
      ["Biggest gain", most((h) => h.delta), (h) => h.delta > 0 && signed(h.delta)],
      ["Biggest drop", most((h) => -h.delta), (h) => h.delta < 0 && signed(h.delta)],
    ].filter(([, h, value]) => value(h));
  const last10 = series.slice(0, 10);
  const record = Object.groupBy(last10, (s) => resultOf(s)[1]);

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
          ...(team.country && { location: { "@type": "Place", name: team.country } }),
          athlete: team.players.map((p) => ({ "@type": "Person", name: p.name, url: absolute(`/player/${p.id}`) })),
        }}
      />
      <section className="card mhero thero">
        <div className="row wrapflex" style={{ gap: 24 }}>
          <Orb src={team.logo} size={124} alt={`${team.name} logo`} name={team.name} />
          <div className="stack grow" style={{ gap: 8, minWidth: 220 }}>
            <span className="eyebrow">{team.country}</span>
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
              <span className="tiny muted strong">VLR Elo</span>
              <b className="hl">{team.rating || "—"}</b>
            </div>
            <div className="stat-tile">
              <span className="tiny muted strong">Elo, last 5</span>
              <b className={mom > 0 ? "win" : mom < 0 ? "loss" : undefined}>{rated.length ? signed(mom) : "—"}</b>
            </div>
            <div className="stat-tile">
              <span className="tiny muted strong">Last {last10.length || 10} series</span>
              <b>
                {last10.length
                  ? [record.win, record.draw, record.loss]
                      .filter((list, i) => list || i !== 1)
                      .map((list) => list?.length ?? 0)
                      .join("–")
                  : "—"}
              </b>
            </div>
          </div>
        </div>
      </section>

      <section className="stack reveal">
        <SectionHead
          icon={<Users size={18} />}
          title="The lineup"
          sub={team.staff.length ? `Staff: ${team.staff.map((s) => `${s.name} (${s.role})`).join(" · ")}` : undefined}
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
          <Empty>VLR lists no players for this team at the moment.</Empty>
        )}
      </section>

      <section className="card reveal">
        <CardHead
          icon={<TrendingUp size={18} />}
          color="var(--mint)"
          title="Elo journey"
          info="VLR's rating after every rated match for this roster core. Slide along the chart for each result."
        />
        {moments ? (
          <div className="split">
            <EloChart series={[elo]} />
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

      <div className="split" style={{ alignItems: "start" }}>
        <section className="stack reveal">
          <SectionHead
            icon={<MapIcon size={18} />}
            title="Where they win"
            sub={
              games.length > 1
                ? `${games.length === MOST_MAPS ? `The latest ${MOST_MAPS} maps` : `${games.length} maps in the last 120 days`}, a dot each, newest first, with the lineup they used most.`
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
                    <span className="tiny muted">{pct(m.rf / (m.rf + m.ra))} of rounds won</span>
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
            silent || <Empty>No maps in the last 120 days.</Empty>
          )}
        </section>

        <section className="stack reveal">
          <SectionHead icon={<Swords size={18} />} title="Recent series" sub="Newest first, with the score of every map." />
          <div className="card">
            {series.length
              ? series.slice(0, 15).map((s) => (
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
              : silent || <Empty>No completed series on record.</Empty>}
          </div>
        </section>
      </div>
    </Page>
  );
}
