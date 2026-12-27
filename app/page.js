import { ArrowRight, Check, FlaskConical, Swords, Target, Trophy, Users } from "lucide-react";
import { getAnalysis, getEvents, getGameAssets, getPlayers, getRankings, getResults, getUpcoming, getUpdated, isLive, known, toCard } from "@/lib/data";
import { Favourites, MatchCard, MatchRow, Outage } from "@/components/live";
import { EventCard, Grade, JsonLd, Page, PlayerCard, SectionHead, TeamSide } from "@/components/ui";
import Sim from "@/components/Sim";
import { AutoRefresh, CountUp, Countdown, Link, Tilt } from "@/components/widgets";
import { LIVE_NOW, SITE_NAME, absolute, pageMeta } from "@/lib/site";

export const metadata = pageMeta({
  title: { absolute: "ValoXplorers: Valorant predictions & esports stats" },
  description:
    "Valorant esports predictions for every pro match: win chances you can take apart, map veto, role-vs-role player stats, team ratings, tournaments and Pick'em.",
  path: "/",
});

// Who the site is, for search engines: the site itself and its publisher.
const SITE_LD = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "@id": `${absolute()}#website`, url: absolute(), name: SITE_NAME, inLanguage: "en", publisher: { "@id": `${absolute()}#org` } },
    { "@type": "Organization", "@id": `${absolute()}#org`, name: SITE_NAME, url: absolute(), logo: absolute("/icon.svg") },
  ],
};

async function Featured({ m }) {
  const { match, team1, team2, series1, series2, prediction: pr } = await getAnalysis(m.id);
  return (
    <section className="card mhero arena" style={{ "--p": pr.p * 100 }} data-room="matches">
      <div className="row between wrapflex">
        <h2 style={{ fontSize: "1.16rem" }}>{match.event}</h2>
        <span className="row wrapflex small muted" style={{ gap: 12 }}>
          <Grade p={pr.p} /> {match.series} · Bo{match.bo}
          {match.state === "live" ? (
            <span className="chip" style={{ "--c": "var(--red)" }}>
              <span className="live-dot" /> {LIVE_NOW}
            </span>
          ) : (
            <Countdown ts={match.time} />
          )}
        </span>
      </div>
      <div className="versus">
        <TeamSide team={team1} side={1} series={series1} score={match.score?.[0]} />
        <Sim p={pr.p} scores={pr.scores} t1={{ tag: team1.tag }} t2={{ tag: team2.tag }} />
        <TeamSide team={team2} side={2} series={series2} score={match.score?.[1]} />
      </div>
      <div className="row center wrapflex" style={{ marginTop: 22 }}>
        <Link href={`/match/${m.id}#why`} prefetch={false} className="btn">
          Why this number <ArrowRight size={16} />
        </Link>
        {!pr.score && (
          <Link href={`/match/${m.id}#veto`} prefetch={false} className="btn">
            <FlaskConical size={16} /> Run your own veto
          </Link>
        )}
      </div>
    </section>
  );
}

// Under the headline: how much there is to look at.
async function Counts({ live }) {
  const [players, teams] = await Promise.all([getPlayers(), getRankings()]);
  const items = [
    [players.length, "pros in the player table"],
    [teams.length, "teams ranked"],
    [live, "tournaments on now"],
  ].filter(([n]) => n > 0);
  return (
    <div className="row wrapflex" style={{ gap: "14px 34px", marginTop: 8 }}>
      {items.map(([value, label]) => (
        <div key={label}>
          <b className="display hl" style={{ fontSize: "2.1rem", fontWeight: 850 }}>
            <CountUp to={value} />
          </b>
          <div className="small muted">{label}</div>
        </div>
      ))}
    </div>
  );
}

async function RoleStars() {
  const [players, assets] = await Promise.all([getPlayers(), getGameAssets()]);
  const stars = ["Duelist", "Initiator", "Controller", "Sentinel"]
    .map((role) => players.filter((p) => p.role === role).sort((a, b) => b.rolePct - a.rolePct || b.rating - a.rating)[0])
    .filter(Boolean)
    .map((p) => toCard(p, assets));
  return (
    <div className="pcards">
      {stars.map((p) => (
        <Tilt key={p.id}>
          <PlayerCard p={p} />
        </Tilt>
      ))}
    </div>
  );
}

export default async function Home() {
  const [upcoming, results, events, players] = await Promise.all([getUpcoming(), getResults(), getEvents(), getPlayers()]);
  const prize = Object.fromEntries(events.map((e) => [e.id, e.prizeValue]));
  const ready = upcoming.filter(known);
  // A match with a number to show: a live one first, then the richest event's next.
  const [featured] = ready
    .filter((m) => m.p != null)
    .sort((a, b) => isLive(b) - isLive(a) || (prize[b.eventId] ?? 0) - (prize[a.eventId] ?? 0) || a.time - b.time);
  const next = ready.filter((m) => m !== featured).slice(0, 8);
  const ongoing = events.filter((e) => e.status === "ongoing").sort((a, b) => b.prizeValue - a.prizeValue);
  // Between seasons there's little on, and what comes next has no teams yet.
  const cups = ongoing.length ? ongoing : events.filter((e) => e.status === "upcoming");
  const fresh = <AutoRefresh at={await getUpdated()} />;

  return (
    <Page>
      <JsonLd data={SITE_LD} />
      <section className="stack" style={{ gap: 14 }}>
        <h1 style={{ maxWidth: 820 }}>
          Valorant predictions you can <span className="hl">play with</span>
        </h1>
        <p className="muted" style={{ maxWidth: 600, fontSize: 17 }}>
          Every pro match gets a win chance you can take apart. Play it a hundred times, run your own veto, and see which player or map moves it.
        </p>
        <Counts live={ongoing.length} />
      </section>

      {!upcoming.length && !results.length && <Outage />}

      {featured && <Featured m={featured} />}

      {next.length > 0 && (
        <section className="stack reveal" data-room="matches">
          <SectionHead icon={<Swords size={18} />} title="Up next">
            <span className="row" style={{ gap: 14 }}>
              {fresh}
              <Link href="/matches" className="btn">
                Full schedule <ArrowRight size={16} />
              </Link>
            </span>
          </SectionHead>
          <div className="rail">
            {next.map((m) => (
              <MatchCard key={m.id} m={m} />
            ))}
            <Link href="/pickem" className="card mcard glow dare" data-room="pickem">
              <Target size={30} />
              <h3>Think you know who wins?</h3>
              <span className="small muted">Call the winners before you see our number.</span>
              <span className="row small strong">
                Make your picks <ArrowRight size={15} />
              </span>
            </Link>
          </div>
        </section>
      )}

      <Favourites matches={ready} />

      {cups.length > 0 && (
        <section className="stack reveal" data-room="events">
          <SectionHead icon={<Trophy size={18} />} title={ongoing.length ? "On now" : "Coming up"}>
            <span className="row" style={{ gap: 14 }}>
              {!next.length && fresh}
              <Link href="/events" className="btn">
                All tournaments <ArrowRight size={16} />
              </Link>
            </span>
          </SectionHead>
          <div className="grid g2">
            {cups.slice(0, 4).map((e) => (
              <EventCard key={e.id} e={e} />
            ))}
          </div>
        </section>
      )}

      {players.length > 0 && (
        <section className="stack reveal" data-room="players">
          <SectionHead
            icon={<Users size={18} />}
            title="Best in role right now"
            sub="Last 90 days. Each card takes its colours from the player's main agent and its rarity from their role score."
          >
            <Link href="/players" className="btn">
              Explore all players <ArrowRight size={16} />
            </Link>
          </SectionHead>
          <RoleStars />
        </section>
      )}

      {results.length > 0 && (
        <section className="stack reveal" data-room="matches">
          <SectionHead icon={<Check size={18} />} title="Just finished">
            <Link href="/results" className="btn">
              All results
            </Link>
          </SectionHead>
          <div className="stack" style={{ gap: 8 }}>
            {results.slice(0, 6).map((m) => (
              <MatchRow key={m.id} m={m} />
            ))}
          </div>
        </section>
      )}
    </Page>
  );
}
