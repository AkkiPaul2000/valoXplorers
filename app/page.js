import { SITE_NAME, absolute, pageMeta } from "@/lib/site";
import { Suspense } from "react";
import { Link } from "@/components/widgets";
import { ArrowRight, Check, CircleDollarSign, FlaskConical, Newspaper, Swords, Target, Trophy, Users } from "lucide-react";
import {
  getAnalysis,
  getBoard,
  getEvents,
  getGameAssets,
  getMarketRecord,
  getNews,
  getPhotoIndex,
  getPlayers,
  getQuickOdds,
  getResults,
  getTrackRecord,
  getUpcoming,
  isLive,
  known,
  noAssets,
  safe,
  soon,
  toCard,
} from "@/lib/data";
import { BestCalls, MatchCard, MatchRow, NewsCard, eventIds } from "@/components/live";
import { EventCard, Grade, JsonLd, Orb, Page, PlayerCard, Responsible, SectionHead, TeamSide, Verdict, shortDate, signed, Outage } from "@/components/ui";
import { bookName } from "@/lib/betting";
import Sim from "@/components/Sim";
import { AutoRefresh, CountUp, Countdown, Odds, Tilt } from "@/components/widgets";

export const revalidate = 60;
export const metadata = pageMeta({
  title: { absolute: "ValoXplorers: Valorant predictions, odds & esports stats" },
  description:
    "Valorant esports predictions for every pro match: win probabilities, map veto, role-vs-role player stats, bookmaker odds compared, live VCT brackets and Pick'em.",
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
  const a = await getAnalysis(m.id).catch(() => null);
  if (!a?.prediction) return null;
  const { match, team1, team2, prediction: pr } = a;
  return (
    <section className="card mhero arena" style={{ "--p": pr.p * 100 }} data-room="matches">
      <div className="row between wrapflex">
        <h2 style={{ fontSize: "1.16rem" }}>{match.event}</h2>
        <span className="row small muted" style={{ gap: 12 }}>
          <Grade p={pr.p} /> {match.series} · Bo{match.bo}
          {match.state === "live" ? (
            <span className="chip" style={{ "--c": "var(--red)" }}>
              <span className="live-dot" /> Live now
            </span>
          ) : (
            match.time && <Countdown ts={match.time} />
          )}
        </span>
      </div>
      <div className="versus">
        <TeamSide team={team1} side={1} series={a.series1} score={match.score?.[0]} />
        <Sim p={pr.p} scores={pr.scores} t1={{ tag: team1.tag }} t2={{ tag: team2.tag }} />
        <TeamSide team={team2} side={2} series={a.series2} score={match.score?.[1]} />
      </div>
      <div className="row center wrapflex" style={{ marginTop: 22 }}>
        <Link href={`/match/${m.id}`} prefetch={false} className="btn">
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

// Social proof under the headline: how much the site tracks and how often it's right.
async function Proof({ live }) {
  const [players, record] = await Promise.all([getPlayers().catch(() => []), soon(getTrackRecord(), 2500, null)]);
  const items = [
    players.length > 0 && [players.length, "pros tracked", 0, ""],
    live > 0 && [live, "events live now", 0, ""],
    record && [record.model.accuracy * 100, "winners called right", 1, "%"],
    record && [record.matches, "matches backtested", 0, ""],
  ].filter(Boolean);
  return (
    <div className="row wrapflex" style={{ gap: "14px 34px", marginTop: 8 }}>
      {items.map(([value, label, decimals, suffix]) => (
        <div key={label}>
          <b className="display hl" style={{ fontSize: "2.1rem", fontWeight: 850 }}>
            <CountUp to={value} decimals={decimals} suffix={suffix} />
          </b>
          <div className="small muted">{label}</div>
        </div>
      ))}
    </div>
  );
}

async function TrackRecord() {
  const r = await soon(getTrackRecord(), 2500, null);
  if (!r) return null;
  return (
    <Link href="/model" className="card glow stack" style={{ gap: 10 }} data-room="model">
      <span className="eyebrow">Track record</span>
      <b className="display hl" style={{ fontSize: "2.8rem", fontWeight: 850 }}>
        <CountUp to={r.model.accuracy * 100} decimals={1} suffix="%" />
      </b>
      <span className="small muted">
        of winners called on {r.model.n.toLocaleString()} matches the model never trained on ({shortDate(r.from)} – {shortDate(r.to)}). How it works →
      </span>
    </Link>
  );
}

// The three best prices on the value board, once it's cached (it costs a VLR page per match).
async function ValueSpots() {
  const [board, track] = await Promise.all([soon(getBoard(), 1500, []), soon(getMarketRecord(), 500, null)]);
  const top = board
    .map((m) => ({ ...m, side: m.ev[0] >= m.ev[1] ? 0 : 1 }))
    .sort((a, b) => b.ev[b.side] - a.ev[a.side])
    .slice(0, 3);
  if (!top.length) return null;
  return (
    <section className="stack reveal" data-room="betting">
      <SectionHead
        icon={<CircleDollarSign size={18} />}
        title="Best prices right now"
        sub={`The best price on each match against our estimate.${
          track?.ours.bets > 0 ? ` Betting signals like these returned ${signed(track.ours.roi * 100, 1)}% over the last ${track.ours.bets} bets.` : ""
        }`}
      >
        <Link href="/betting" className="btn">
          Value board <ArrowRight size={16} />
        </Link>
      </SectionHead>
      <div className="grid g3">
        {top.map((m) => {
          const s = m.side;
          return (
            <Link key={m.id} href={`/match/${m.id}#betting`} prefetch={false} className="card glow spot">
              <div className="row between tiny">
                <b>{m.eta ? `in ${m.eta}` : "Soon"}</b>
                <span className="dim ellipsis">{m.event}</span>
              </div>
              <div className="row" style={{ gap: 10 }}>
                <Orb src={m.teams[s].logo} size={44} name={m.teams[s].name} />
                <div className="grow">
                  <b className="display ellipsis" style={{ display: "block", fontSize: "1.2rem" }}>
                    {m.teams[s].name}
                  </b>
                  <span className="tiny muted">vs {m.teams[1 - s].name}</span>
                </div>
                <Verdict ev={m.ev[s]} />
              </div>
              <div className="row between">
                <b className="display" style={{ fontSize: "1.7rem" }}>
                  <Odds value={m.best[s].odds} />
                </b>
                <span className="small muted">
                  {bookName(m.best[s].book)} · <b className={m.ev[s] >= 0 ? "win" : "loss"}>{signed(m.ev[s] * 100, 1)}%</b> expected
                </span>
              </div>
            </Link>
          );
        })}
      </div>
      <Responsible />
    </section>
  );
}

async function RoleStars() {
  const [players, photos, assets] = await Promise.all([safe(getPlayers(), []), soon(getPhotoIndex(), 2500, {}), getGameAssets().catch(() => noAssets)]);
  const stars = ["Duelist", "Initiator", "Controller", "Sentinel"]
    .map((role) => players.filter((p) => p.role === role).sort((a, b) => b.rolePct - a.rolePct || b.rating - a.rating)[0])
    .filter(Boolean)
    .map((p) => toCard(p, assets, photos));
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
  const [upcoming, results, events, news, odds] = await Promise.all([
    safe(getUpcoming(), []),
    safe(getResults(), []),
    safe(getEvents(), []),
    safe(getNews(), []),
    soon(getQuickOdds(), 2000, null),
  ]);
  const prize = Object.fromEntries(events.map((e) => [e.name, e.prizeValue]));
  const ready = upcoming.filter(known);
  // A match with odds to show: a live one first, then the richest event's next.
  const rated = (m) => odds?.prob(...m.teams.map((t) => odds.team(t.name))) != null;
  const [featured] = ready.toSorted((a, b) => rated(b) - rated(a) || isLive(b) - isLive(a) || (prize[b.event] ?? 0) - (prize[a.event] ?? 0));
  const next = ready.filter((m) => m !== featured).slice(0, 8);
  const ongoing = events.filter((e) => e.status === "ongoing").sort((a, b) => b.prizeValue - a.prizeValue);

  return (
    <Page>
      <JsonLd data={SITE_LD} />
      <section className="stack" style={{ gap: 14 }}>
        <h1 style={{ maxWidth: 820 }}>
          Valorant predictions you can <span className="hl">play with</span>
        </h1>
        <p className="muted" style={{ maxWidth: 600, fontSize: 17 }}>
          Every pro match gets a win probability you can take apart. Play it a hundred times, run your own veto, and see which player, map or price moves it.
        </p>
        <Suspense fallback={null}>
          <Proof live={ongoing.length} />
        </Suspense>
      </section>

      {!upcoming.length && <Outage />}

      {featured && (
        <Suspense fallback={<div className="card skeleton" style={{ height: 380 }} />}>
          <Featured m={featured} />
        </Suspense>
      )}

      {next.length > 0 && (
        <section className="stack reveal" data-room="matches">
          <SectionHead icon={<Swords size={18} />} title="Up next">
            <span className="row" style={{ gap: 14 }}>
              <AutoRefresh at={Date.now()} every={revalidate} />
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
              <h3>Think you can beat the model?</h3>
              <span className="small muted">Call the winners. You both get graded on the same matches.</span>
              <span className="row small strong">
                Make your picks <ArrowRight size={15} />
              </span>
            </Link>
          </div>
        </section>
      )}

      <Suspense fallback={null}>
        <BestCalls matches={ready} />
      </Suspense>

      <Suspense fallback={null}>
        <ValueSpots />
      </Suspense>

      {(news.length > 0 || ongoing.length > 0) && (
        <div className="split">
          {news.length > 0 && (
            <section className="stack reveal" data-room="news">
              <SectionHead icon={<Newspaper size={18} />} title="Fresh off the server">
                <Link href="/news" className="btn">
                  All news <ArrowRight size={16} />
                </Link>
              </SectionHead>
              <div className="grid g2">
                {news.slice(0, 4).map((n) => (
                  <NewsCard key={n.id} n={n} />
                ))}
              </div>
            </section>
          )}
          {ongoing.length > 0 && (
            <aside className="stack reveal" data-room="events">
              <SectionHead icon={<Trophy size={18} />} title="On now">
                <Link href="/events" className="btn">
                  All events
                </Link>
              </SectionHead>
              {ongoing.slice(0, 4).map((e) => (
                <EventCard key={e.id} e={e} />
              ))}
              <Suspense fallback={null}>
                <TrackRecord />
              </Suspense>
            </aside>
          )}
        </div>
      )}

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
        <Suspense fallback={<div className="skeleton" style={{ height: 320 }} />}>
          <RoleStars />
        </Suspense>
      </section>

      {results.length > 0 && (
        <section className="stack reveal" data-room="matches">
          <SectionHead icon={<Check size={18} />} title="Just finished">
            <Link href="/results" className="btn">
              All results
            </Link>
          </SectionHead>
          <div className="stack" style={{ gap: 8 }}>
            {results.slice(0, 6).map((m) => (
              <MatchRow key={m.id} m={m} eventId={eventIds(events)[m.event]} />
            ))}
          </div>
        </section>
      )}
    </Page>
  );
}
