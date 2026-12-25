import { Link } from "@/components/widgets";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowUpRight, Award, BriefcaseBusiness, ChartScatter, Crosshair, Radar, Swords, Trophy, Users } from "lucide-react";
import { getGameAssets, getPlayerProfile, getPlayers, noAssets, toCard } from "@/lib/data";
import { RADAR, primaryRole, radarProfile } from "@/lib/model";
import { playstyle } from "@/lib/playstyle";
import { Peers } from "@/components/DotMap";
import {
  CardHead,
  Crumbs,
  Empty,
  Flag,
  JsonLd,
  Logo,
  Page,
  PlayerCard,
  RoleChip,
  ROLE_META,
  STAT_LABELS,
  TierBadge,
  pct,
  resultOf,
  shortDate,
  Outage,
} from "@/components/ui";
import { absolute, pageMeta } from "@/lib/site";
import { RadarChart, Tilt } from "@/components/widgets";

export const revalidate = 3600;
export const generateStaticParams = async () => [];

const summary = (profile, row) =>
  `${profile.name}${profile.real ? ` (${profile.real})` : ""}${profile.team ? `, ${profile.team.name}` : ""}: Valorant ${row?.rating != null ? `${row.role.toLowerCase()} rated ${row.rating.toFixed(2)} with ${Math.round(row.acs)} ACS over the last 90 days` : "stats over the last 90 days"}, agent pool, results and earnings.`;

export async function generateMetadata({ params }) {
  const { id } = await params;
  const [profile, players] = await Promise.all([getPlayerProfile(id).catch(() => undefined), getPlayers().catch(() => [])]);
  if (!profile) return pageMeta({ title: "Valorant player", description: "Valorant pro player stats and agents.", path: `/player/${id}`, noindex: true });
  return pageMeta({
    title: `${profile.name} Valorant stats, agents & rating`,
    description: summary(
      profile,
      players.find((p) => p.id === id),
    ),
    path: `/player/${id}`,
    image: `/player/${id}/opengraph-image`,
  });
}

const KEYS = ["rating", "acs", "kd", "kast", "adr", "kpr", "apr", "fkpr", "fdpr"];

// Round-weighted averages across agents, for players with too few rounds for the 90-day table. An agent VLR has no
// number for stays out of that number's average.
function fromAgents(agents) {
  const rounds = (list) => list.reduce((s, a) => s + a.rounds, 0);
  const mean = (key) => {
    const rated = agents.filter((a) => a[key] != null);
    return rounds(rated) ? rated.reduce((s, a) => s + a[key] * a.rounds, 0) / rounds(rated) : null;
  };
  return { rounds: rounds(agents), clp: null, ...Object.fromEntries(KEYS.map((key) => [key, mean(key)])) };
}

// "UNITED STATES" → "United States"
const inWords = (country) => country?.toLowerCase().replace(/(?<![\p{L}'’])(?!(?:and|of|the)\b)\p{L}/gu, (c) => c.toUpperCase());
// "1st" → 1, up to third; "3rd–4th" and lower are no medal.
const medal = (place) => (/^[123](st|nd|rd)$/.test(place) ? place[0] : undefined);

export default async function PlayerPage({ params }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [profile, listed, assets] = await Promise.all([
    getPlayerProfile(id).catch(() => undefined),
    getPlayers().catch(() => null),
    getGameAssets().catch(() => noAssets),
  ]);
  if (profile === undefined) {
    return (
      <Page>
        <Outage />
      </Page>
    );
  }
  if (!profile) notFound();

  const players = listed ?? [];
  const silent = !listed && "VLR isn't sending the player table right now, so there's nobody to compare with.";
  const row = players.find((p) => p.id === id);
  const agents = profile.agents.map((a) => ({ ...a, pct: Math.round(a.use * 100) }));
  const role = row?.role ?? primaryRole(agents);
  const stats = row ?? { ...fromAgents(profile.agents), rolePct: null };
  const card = toCard({ ...stats, id, name: profile.name, team: profile.team?.name ?? "Free agent", agents, photo: profile.photo, role }, assets, {
    [id]: { teamName: profile.team?.name, teamLogo: profile.team?.logo },
  });
  // Without a rating VLR has no numbers to compare; such players would only count as zeros.
  const peers = players.filter((p) => p.role === role && p.rating != null);
  const ranked = row?.rating != null && peers.length > 5;
  const group = role === "Flex" ? "players" : `${role.toLowerCase()}s`;
  const profileOf = (p) => ({ values: radarProfile(p, peers), raw: RADAR.map(({ key }) => STAT_LABELS[key][1](p[key])) });
  const own = ranked && profileOf(row);
  const style = own && playstyle(RADAR, own.values, group);
  const slim = ({ name, team, rating, acs, kd, kast, adr, fkpr }) => ({ name, team, rating, acs, kd, kast, adr, fkpr });
  const country = inWords(profile.country);
  const medals = Object.groupBy(profile.placements, (p) => medal(p.place) ?? "none");
  const tally = ["1", "2", "3"].flatMap((n) => (medals[n] ? `${medals[n].length}× ${{ 1: "first", 2: "second", 3: "third" }[n]}` : []));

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
            ...(profile.real && { alternateName: profile.real }),
            ...(profile.photo && { image: profile.photo }),
            ...(country && { nationality: country }),
            ...(profile.team && {
              memberOf: { "@type": "SportsTeam", name: profile.team.name, ...(profile.team.id && { url: absolute(`/team/${profile.team.id}`) }) },
            }),
            ...(profile.socials.length && { sameAs: profile.socials.map((x) => x.href) }),
          },
        }}
      />
      <section className="card mhero">
        <div className="phero">
          <Tilt>
            <PlayerCard p={card} eager />
          </Tilt>
          <div className="stack" style={{ gap: 18 }}>
            <div>
              <span className="eyebrow">
                <Flag cc={profile.flag} /> {country}
              </span>
              <h1 className="phero-name" style={{ "--n": profile.name.length }}>
                {profile.name}
              </h1>
              {profile.real && <p className="muted">{profile.real}</p>}
            </div>
            {style && (
              <p className="read">
                <b style={{ "--c": ROLE_META[role].color }}>{style.name}</b> {style.text}
              </p>
            )}
            <div className="row wrapflex">
              <RoleChip role={role} />
              {ranked && <TierBadge score={row.rolePct} />}
              <span className="chip">{stats.rounds ? `${Math.round(stats.rounds)} rounds · 90 days` : "No rounds in the last 90 days"}</span>
              {profile.winnings && (
                <span className="chip" style={{ "--c": "var(--yellow)" }}>
                  <Trophy size={13} /> {profile.winnings} earned
                </span>
              )}
            </div>
            {profile.team && (
              <Link href={`/team/${profile.team.id}`} prefetch={false} className="row" style={{ width: "fit-content" }}>
                <Logo src={profile.team.logo} size={34} />
                <span>
                  <b>{profile.team.name}</b>
                  <span className="tiny muted" style={{ display: "block" }}>
                    {profile.team.note}
                  </span>
                </span>
              </Link>
            )}
            {profile.socials.length > 0 && (
              <div className="row wrapflex">
                {profile.socials.map((s) => (
                  <a key={s.href} href={s.href} target="_blank" rel="noopener noreferrer" className="chip">
                    {s.label} <ArrowUpRight size={12} />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="split">
        <section className="card reveal among">
          <CardHead
            icon={<Users size={18} />}
            title={`Among ${group}`}
            info="Everyone in this role with 100+ rounds in the last 90 days is a dot. Press a stat to line them all up by it."
          >
            {ranked && (
              <Link href={`/players#view=map&q=${encodeURIComponent(profile.name)}`} className="chip" style={{ "--c": "var(--accent)" }}>
                <ChartScatter size={14} /> On the map
              </Link>
            )}
          </CardHead>
          {stats.rating != null && peers.length > 5 ? (
            <>
              <Peers
                me={{ id, ...slim({ ...stats, name: profile.name, team: profile.team?.name }) }}
                peers={peers.filter((p) => p.id !== id).map((p) => ({ id: p.id, ...slim(p) }))}
                role={group}
                color={ROLE_META[role].color}
              />
              {!row && (
                <p className="small muted" style={{ marginTop: 8 }}>
                  That&apos;s from {Math.round(stats.rounds)} rounds, too few for a role score: read it loosely.
                </p>
              )}
            </>
          ) : (
            <Empty>
              {silent || (stats.rounds ? "VLR has no rating for this player's recent rounds." : "Fills in once this player is back in a match on VLR.")}
            </Empty>
          )}
        </section>

        <section className="card reveal">
          <CardHead
            icon={<Radar size={18} />}
            title="Playstyle radar"
            info={`Each axis is a percentile against every ${role.toLowerCase()} with 100+ rounds in 90 days. Survival is flipped first deaths: higher means dying first less often.`}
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
            <Empty>
              {silent ||
                (row
                  ? "Needs a rating from VLR, which this player's recent rounds don't have."
                  : "Appears once this player has 100 rounds in the last 90 days.")}
            </Empty>
          )}
        </section>
      </div>

      <section className="card reveal">
        <CardHead
          icon={<Crosshair size={18} />}
          color="var(--orange)"
          title="Agent pool"
          info="Last 90 days. The larger an agent's tile, the more of the maps it was played on."
        />
        {agents.length ? (
          <>
            <div className="agents">
              {agents.slice(0, 5).map((a) => {
                const art = assets.agents[a.agent];
                return (
                  <div key={a.agent} className="agent-tile" style={{ "--c1": art?.colors[0], "--maps": a.maps }}>
                    {art?.portrait && <Image className="portrait" src={art.portrait} alt="" fill sizes="220px" />}
                    <b className="display">{pct(a.use)}</b>
                    <h3>{art?.name ?? a.agent}</h3>
                    <span className="tiny muted">
                      {a.maps} {a.maps === 1 ? "map" : "maps"} · {a.rounds} rounds
                    </span>
                    <span className="agent-stats">
                      {[
                        ["RTG", a.rating?.toFixed(2)],
                        ["ACS", a.acs?.toFixed(0)],
                        ["K:D", a.kd?.toFixed(2)],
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
          <Empty>No maps in the last 90 days.</Empty>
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
                  <Link key={`${t.id}${i}`} href={`/team/${t.id}`} prefetch={false} data-now={i === 0 && profile.team ? "" : undefined}>
                    <Logo src={t.logo} size={26} />
                    <span className="grow">
                      <b>{t.name}</b>
                      {t.note && <span className="tiny muted">{t.note}</span>}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>

        <section className="card reveal">
          <CardHead icon={<Award size={18} />} color="var(--orange)" title="Trophy cabinet" />
          {profile.placements.length ? (
            <>
              <p className="small muted">
                {profile.placements.length === 1 ? "One result" : `${profile.placements.length} results`} on record, newest first.
                {tally.length > 0 && ` ${tally.join(", ")}.`}
              </p>
              <div className="shelf">
                {profile.placements.map((p, i) => (
                  <Link
                    key={i}
                    href={`/event/${p.id}`}
                    prefetch={false}
                    className="place"
                    data-place={medal(p.place)}
                    title={`${p.place || "Placed"} · ${p.event}`}
                  >
                    {parseInt(p.place) || "–"}
                  </Link>
                ))}
              </div>
              {profile.placements.slice(0, 9).map((p) => (
                <Link key={`${p.id}${p.stage}`} href={`/event/${p.id}`} prefetch={false} className="list-row">
                  <span className="tier finish" data-place={medal(p.place)}>
                    {p.place || "—"}
                  </span>
                  <span className="grow">
                    <b className="ellipsis" style={{ display: "block" }}>
                      {p.event}
                    </b>
                    <span className="tiny dim">{p.stage}</span>
                  </span>
                  {p.prize && <span className="small strong">{p.prize}</span>}
                </Link>
              ))}
            </>
          ) : (
            <Empty>No placements on record yet.</Empty>
          )}
        </section>
      </div>
    </Page>
  );
}
