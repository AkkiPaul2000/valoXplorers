import Image from "next/image";
import { notFound } from "next/navigation";
import { BriefcaseBusiness, ChartScatter, Crosshair, Newspaper, Radar, Swords, Trophy, Users } from "lucide-react";
import { getGameAssets, getPlayer, getPlayers, toCard } from "@/lib/data";
import { RADAR, radarProfile } from "@/lib/model";
import { playstyle } from "@/lib/playstyle";
import { Peers } from "@/components/DotMap";
import {
  CardHead,
  Crumbs,
  Empty,
  JsonLd,
  Logo,
  Page,
  PlayerCard,
  RoleChip,
  ROLE_META,
  STAT_LABELS,
  Said,
  TeamLink,
  TierBadge,
  hasPhoto,
  longDate,
  ours,
  pct,
  photoOf,
  resultOf,
  shortDate,
} from "@/components/ui";
import { Link, RadarChart, Tilt } from "@/components/widgets";
import { absolute, pageMeta } from "@/lib/site";
import credits from "@/public/photos/credits.json";

// Which 90 days the numbers are from: up to today, or up to the last match of someone who hasn't played since.
const days = ({ then }) => (then ? `the 90 days up to ${longDate(then)}` : "the last 90 days");
const summary = ({ name, team, card }) =>
  `${name}${team ? `, ${team.name}` : ""}: Valorant ${card.rolePct != null ? `${card.role.toLowerCase()} rated ${card.rating.toFixed(2)} with ${Math.round(card.adr)} damage a round over` : "stats over"} ${days(card)}, agent pool, results and tournaments.`;

export async function generateMetadata({ params }) {
  const { id } = await params;
  const profile = await getPlayer(id);
  if (!profile) return pageMeta({ title: "Valorant player", description: "Valorant pro player stats and agents.", path: `/player/${id}`, noindex: true });
  return pageMeta({
    title: `${profile.name} Valorant stats, agents & rating`,
    description: summary(profile),
    path: `/player/${id}`,
    image: `/player/${id}/opengraph-image`,
  });
}

const slim = ({ id, name, team, rating, kd, kas, adr, kpr, fkpr }) => ({ id, name, team, rating, kd, kas, adr, kpr, fkpr });

export default async function PlayerPage({ params }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [profile, assets] = await Promise.all([getPlayer(id), getGameAssets()]);
  if (!profile) notFound();

  const { name, team, card, gone, news } = profile;
  const row = card.rolePct != null && card; // with 100 rounds or more in 90 days
  const players = await getPlayers(card.until); // everyone in those same days
  const agents = profile.agents.map((a) => ({ ...a, pct: Math.round(a.use * 100) }));
  const { role } = card;
  const stats = { ...card, id, name, team: team?.name ?? "No team", teamName: team?.name, teamLogo: team?.logo, agents, role };
  const peers = players.filter((p) => p.role === role);
  const ranked = row && peers.length > 5;
  const group = role === "Flex" ? "players" : `${role.toLowerCase()}s`;
  const profileOf = (p) => ({ values: radarProfile(p, peers), raw: RADAR.map(({ key }) => STAT_LABELS[key][1](p[key])) });
  const own = ranked && profileOf(row);
  const style = own && playstyle(RADAR, own.values, group);
  const credit = hasPhoto(id) && credits[id];

  return (
    <Page>
      <Crumbs
        items={[
          ["Home", "/"],
          ["Players", "/players"],
          [profile.name, `/player/${id}`],
        ]}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ProfilePage",
          url: absolute(`/player/${id}`),
          mainEntity: {
            "@type": "Person",
            name: profile.name,
            description: summary(profile, row),
            ...(team && {
              memberOf: { "@type": "SportsTeam", name: team.name, ...(team.id && { url: absolute(`/team/${team.id}`) }) },
            }),
          },
        }}
      />
      <section className="card mhero">
        <div className="phero">
          <Tilt>
            <PlayerCard p={toCard(stats, assets)} eager />
          </Tilt>
          <div className="stack" style={{ gap: 18 }}>
            <h1 className="phero-name" style={{ "--n": profile.name.length }}>
              {profile.name}
            </h1>
            {style && (
              <p className="read">
                <b style={{ "--c": ROLE_META[role].color }}>{style.name}</b> {style.text}
              </p>
            )}
            <div className="row wrapflex">
              <RoleChip role={role} />
              {ranked && <TierBadge score={row.rolePct} />}
              <span className="chip" style={{ whiteSpace: "normal" }}>
                {Math.round(stats.rounds)} rounds in {days(card)}
              </span>
            </div>
            {team && (
              <TeamLink t={team} className="row phero-team">
                <Logo src={team.logo} size={34} />
                <span>
                  <b>{team.name}</b>
                  <span className="tiny muted">{[team.note, gone?.note].filter(Boolean).join(", ")}</span>
                </span>
              </TeamLink>
            )}
            {credit && (
              <figure className="phero-photo">
                <Image src={photoOf(id)} alt={`${name}, the whole photo`} width={640} height={427} sizes="225px" />
                <figcaption className="tiny muted">
                  “
                  <a href={credit.from} target="_blank" rel="noopener noreferrer" className="inline-link">
                    {credit.title}
                  </a>
                  ” by {credit.by},{" "}
                  <a href={credit.terms} target="_blank" rel="noopener noreferrer" className="inline-link">
                    {credit.license}
                  </a>
                  {credit.cut ? ", cut out of a larger picture" : ". The card and the lists show a part of it"}.
                </figcaption>
              </figure>
            )}
          </div>
        </div>
      </section>

      {news.length > 0 && (
        <section className="card reveal" data-room="news">
          <CardHead
            icon={<Newspaper size={18} />}
            title={`News about ${name}`}
            info="What teams have announced, with a link to where. A rumour is what others report and no team has confirmed."
          />
          <Said list={news} />
        </section>
      )}

      <div className="split">
        <section className="card reveal among">
          <CardHead
            icon={<Users size={18} />}
            title={`Among ${group}`}
            info={`Everyone in this role with 100+ rounds in ${days(card)} is a dot. Press a stat to line them all up by it.`}
          >
            {ranked && !card.then && (
              <Link href={`/players#view=map&q=${encodeURIComponent(profile.name)}`} className="chip" style={{ "--c": "var(--accent)" }}>
                <ChartScatter size={14} /> On the map
              </Link>
            )}
          </CardHead>
          {peers.length > 5 ? (
            <>
              <Peers me={slim(stats)} peers={peers.filter((p) => p.id !== id).map(slim)} role={group} color={ROLE_META[role].color} />
              {!row && (
                <p className="small muted" style={{ marginTop: 8 }}>
                  That&apos;s from {Math.round(stats.rounds)} rounds, too few for a role score: read it loosely.
                </p>
              )}
            </>
          ) : (
            <Empty>Not enough players in this role to compare with.</Empty>
          )}
        </section>

        <section className="card reveal">
          <CardHead
            icon={<Radar size={18} />}
            title="Playstyle radar"
            info={`Each axis is a percentile against every ${role.toLowerCase()} with 100+ rounds in 90 days. Survival is flipped deaths per round, and Presence is the share of rounds with a kill, an assist or a survival.`}
          />
          {ranked ? (
            <RadarChart
              axes={RADAR}
              series={[{ name: profile.name, role: role.toLowerCase(), color: "var(--t1)", ...own }]}
              options={peers
                .filter((p) => p.id !== id)
                .sort((a, b) => b.rolePct - a.rolePct)
                .map((p) => ({ id: p.id, name: p.name, team: p.team, ...profileOf(p) }))}
            />
          ) : (
            <Empty>Takes 100 rounds in 90 days, and this player had fewer.</Empty>
          )}
        </section>
      </div>

      <section className="card reveal">
        <CardHead
          icon={<Crosshair size={18} />}
          color="var(--orange)"
          title="Agent pool"
          info={`From ${days(card)}. The larger an agent's tile, the more of the maps it was played on.`}
        />
        {agents.length ? (
          <>
            <div className="agents">
              {agents.slice(0, 5).map((a) => {
                const art = assets.agents[a.agent];
                return (
                  <div key={a.agent} className="agent-tile" style={{ "--c1": art?.colors[0], "--maps": a.maps }}>
                    {art?.portrait && <Image className="portrait" src={ours(art.portrait)} alt="" fill sizes="220px" />}
                    <b className="display">{pct(a.use)}</b>
                    <h3>{art?.name ?? a.agent}</h3>
                    <span className="tiny muted">
                      {a.maps} {a.maps === 1 ? "map" : "maps"} · {a.rounds} rounds
                    </span>
                    <span className="agent-stats">
                      {[
                        ["RTG", a.rating?.toFixed(2)],
                        ["K:D", a.kd.toFixed(2)],
                        ["ADR", a.adr.toFixed(0)],
                      ].map(([label, value]) => (
                        <span key={label}>
                          {label} <b>{value ?? "—"}</b>
                        </span>
                      ))}
                    </span>
                  </div>
                );
              })}
            </div>
            {agents.length > 5 && (
              <p className="small muted" style={{ marginTop: 12 }}>
                Also played:{" "}
                {agents
                  .slice(5)
                  .map((a) => `${assets.agents[a.agent]?.name ?? a.agent} (${pct(a.use)})`)
                  .join(", ")}
              </p>
            )}
          </>
        ) : (
          <Empty>No agents on record.</Empty>
        )}
      </section>

      <div className="grid g2">
        <div className="stack">
          <section className="card reveal">
            <CardHead icon={<Swords size={18} />} color="var(--mint)" title="Recent matches" />
            {profile.results.length ? (
              profile.results.map((r) => (
                <Link key={r.id} href={`/match/${r.id}`} prefetch={false} className="list-row">
                  <b className={`display ${resultOf(r)[1]}`} style={{ width: 40 }}>
                    {r.rf}–{r.ra}
                  </b>
                  <Logo src={r.oppLogo} size={26} />
                  <span className="grow">
                    <b className="ellipsis" style={{ display: "block" }}>
                      {r.opponent}
                    </b>
                    <span className="tiny dim ellipsis" style={{ display: "block" }}>
                      {r.event}
                    </span>
                  </span>
                  <span className="tiny dim">{shortDate(r.date)}</span>
                </Link>
              ))
            ) : (
              <Empty>No recent matches.</Empty>
            )}
          </section>

          {(profile.team || profile.pastTeams.length > 0) && (
            <section className="card reveal">
              <CardHead icon={<BriefcaseBusiness size={18} />} color="var(--mint)" title="Career" />
              <div className="career">
                {[profile.team, ...profile.pastTeams].filter(Boolean).map((t, i) => (
                  <TeamLink key={i} t={t} className={i === 0 && team ? "now" : undefined}>
                    <Logo src={t.logo} size={26} />
                    <span className="grow">
                      <b>{t.name}</b>
                      <span className="tiny muted">{t.note}</span>
                    </span>
                  </TeamLink>
                ))}
              </div>
            </section>
          )}
        </div>

        <section className="card reveal">
          <CardHead icon={<Trophy size={18} />} color="var(--orange)" title="Tournaments" info="Matches won and lost at each one, in the last two years." />
          {profile.events.length ? (
            profile.events.slice(0, 14).map((e) => (
              <Link key={e.id} href={`/event/${e.id}`} prefetch={false} className="list-row">
                <Logo src={e.logo} size={26} />
                <span className="grow">
                  <b className="ellipsis" style={{ display: "block" }}>
                    {e.name}
                  </b>
                  <span className="tiny dim">Last match {shortDate(e.last)}</span>
                </span>
                <b className="display">
                  {e.won}–{e.lost}
                </b>
              </Link>
            ))
          ) : (
            <Empty>No matches on record yet.</Empty>
          )}
        </section>
      </div>
    </Page>
  );
}
