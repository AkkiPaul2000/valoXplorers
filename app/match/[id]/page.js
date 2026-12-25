import { absolute, pageMeta } from "@/lib/site";
import { Link } from "@/components/widgets";
import { notFound } from "next/navigation";
import { ViewTransition } from "react";
import { ArrowLeftRight, CircleDollarSign, FlaskConical, Map as MapIcon, ShieldQuestion, Sigma, Swords, Target, TrendingUp } from "lucide-react";
import { ELITE, getAnalysis, getGameAssets, getMarketRecord, getPlayers, noAssets, soon } from "@/lib/data";
import { bookName, margin } from "@/lib/betting";
import { BettingDesk } from "@/components/Betting";
import { CORE, ROLE_WEIGHTS, ROLES, WEIGHTS, playerEdge, sigmoid } from "@/lib/model";
import Sim from "@/components/Sim";
import VetoLab from "@/components/VetoLab";
import Why from "@/components/Why";
import {
  Agent,
  CardHead,
  Crumbs,
  Empty,
  Form,
  Grade,
  JsonLd,
  Logo,
  MapArt,
  Outage,
  Page,
  Responsible,
  ROLE_META,
  RoleChip,
  STAT_LABELS,
  SubNav,
  TeamSide,
  TierBadge,
  Face,
  eloLine,
  pct,
  roleStats,
  shortDate,
  signed,
} from "@/components/ui";
import { AutoRefresh, Countdown, EloChart, LocalTime, Moved, Odds } from "@/components/widgets";

export const revalidate = 120;
export const generateStaticParams = async () => [];

const teamsOf = (a) => [a.team1 ?? a.match.teams[0], a.team2 ?? a.match.teams[1]];
const day = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

// One sentence for search results and link previews, from the same numbers as the page.
function summary(a) {
  const { match, prediction: pr } = a;
  const [t1, t2] = teamsOf(a);
  const where = [match.event, match.series].filter(Boolean).join(", ");
  const when = match.time ? day(match.time) : "";
  if (match.state === "final" && match.score) {
    return `${t1.name} ${match.score[0]}–${match.score[1]} ${t2.name}${where ? ` at ${where}` : ""}${when ? ` (${when})` : ""}: maps, role duels, form and head-to-head.`;
  }
  if (!pr) return `${t1.name} vs ${t2.name}${where ? ` at ${where}` : ""}${when ? `, ${when}` : ""}: preview, form and head-to-head.`;
  const fav = pr.p >= 0.5 ? t1 : t2;
  return `${t1.name} vs ${t2.name} prediction${where ? ` for ${where}` : ""}${when ? `, ${when}` : ""}: ${fav.name} ${pct(Math.max(pr.p, 1 - pr.p))} to win${a.decision.likely ? `, most likely ${scoreText(a.decision.likely, t1, t2)}` : ""}. Map veto, role duels and bookmaker odds compared.`;
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const a = await getAnalysis(id).catch(() => undefined);
  const [t1, t2] = a?.match ? teamsOf(a) : [];
  if (!t1 || !t2) return pageMeta({ title: "Valorant match", description: "Pro Valorant match preview and prediction.", path: `/match/${id}`, noindex: !a });
  return pageMeta({
    title: `${t1.name} vs ${t2.name} ${a.match.state === "final" ? "result & stats" : "prediction & odds"}`,
    description: summary(a),
    path: `/match/${id}`,
    image: `/match/${id}/opengraph-image`,
  });
}

// The match as a SportsEvent for search engines: teams, start time, tournament.
function matchLd(a, id) {
  const { match } = a;
  return {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: teamsOf(a)
      .map((t) => t.name)
      .join(" vs "),
    description: summary(a),
    sport: "Valorant",
    url: absolute(`/match/${id}`),
    image: absolute(`/match/${id}/opengraph-image`),
    ...(match.time && { startDate: new Date(match.time).toISOString() }),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
    location: { "@type": "VirtualLocation", url: `https://www.vlr.gg/${id}` },
    competitor: teamsOf(a).map((t) => ({
      "@type": "SportsTeam",
      name: t.name,
      ...(t.logo && { logo: t.logo }),
      ...(t.id && { url: absolute(`/team/${t.id}`) }),
    })),
    ...(match.event && { superEvent: { "@type": "SportsEvent", name: match.event, ...(match.eventId && { url: absolute(`/event/${match.eventId}`) }) } }),
  };
}

const sideColor = (side) => (side === 1 ? "var(--t1)" : side === 2 ? "var(--t2)" : "var(--yellow)");
const scoreText = (score, t1, t2) => {
  const [x, y] = score.split("-").map(Number);
  return x > y ? `${t1.tag} ${x}–${y}` : `${t2.tag} ${y}–${x}`;
};
const topComp = (rec) => Object.values(rec?.comps ?? {}).sort((a, b) => b.n - a.n)[0];

export default async function MatchPage({ params }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [a, players, assets, track] = await Promise.all([
    getAnalysis(id).catch(() => undefined),
    getPlayers().catch(() => []),
    getGameAssets().catch(() => noAssets),
    soon(getMarketRecord(), 500, null),
  ]);
  if (a === undefined) {
    return (
      <Page>
        <Outage />
      </Page>
    );
  }
  if (!a) notFound();
  const pr = a.prediction;
  const [t1, t2] = teamsOf(a);

  return (
    <Page>
      <Crumbs
        items={[
          ["Home", "/"],
          ["Matches", "/matches"],
          ...(a.match.eventId ? [[a.match.event, `/event/${a.match.eventId}`]] : []),
          [`${t1?.name ?? "TBD"} vs ${t2?.name ?? "TBD"}`, `/match/${id}`],
        ]}
      />
      {t1 && t2 && <JsonLd data={matchLd(a, id)} />}
      <Hero a={a} />
      {pr ? (
        <>
          <SubNav
            label="Match sections"
            items={[
              ...(a.match.state === "final" ? [] : [["call", "The call"]]),
              ["why", "Why this number"],
              ...(a.match.state === "upcoming" || a.match.closing?.length > 0 ? [["betting", "Betting"]] : []),
              ...(pr.score ? [] : [["veto", "Veto lab"]]),
              ["duels", "Role duels"],
              ["maps", "Maps"],
              ["form", "Form & H2H"],
            ]}
          />
          {a.match.state !== "final" && <Call a={a} />}
          <div id="why" className="stack">
            <Factors a={a} />
            {a.match.state !== "final" && <StressTests a={a} />}
          </div>
          {a.match.state === "upcoming" && <Desk a={a} track={track} />}
          {a.match.state === "final" && a.match.closing?.length > 0 && <Closing a={a} />}
          {!pr.score && (
            <section id="veto" className="card reveal">
              <CardHead
                icon={<FlaskConical size={18} />}
                color="var(--orange)"
                title="Veto lab"
                info="Ban and pick maps in turn and watch the series odds react. Each map's odds come from the same model as the headline number. The steps you haven't played yet are the model's guess."
              />
              {pr.pool.length > 1 ? (
                <VetoLab
                  t1={{ tag: a.team1.tag, name: a.team1.name }}
                  t2={{ tag: a.team2.tag, name: a.team2.name }}
                  bo={pr.bo}
                  base={pr.base}
                  pool={pr.pool.map((m) => ({ map: m.map, edge: m.edge, r1: m.r1 && { w: m.r1.w, l: m.r1.l }, r2: m.r2 && { w: m.r2.w, l: m.r2.l } }))}
                  modelSteps={pr.steps}
                  known={pr.vetoKnown}
                  art={Object.fromEntries(pr.pool.map((m) => [m.map, assets.maps[m.map]?.splash ?? null]))}
                />
              ) : (
                <Empty>The lab opens once the teams have a pool of recent maps to veto from.</Empty>
              )}
            </section>
          )}
          <section id="duels" className="card reveal">
            <Duels a={a} players={players} />
          </section>
          <section id="maps" className="card reveal">
            <Maps a={a} assets={assets} />
          </section>
          <div id="form" className="stack">
            <FormCard a={a} />
            <H2H a={a} />
          </div>
        </>
      ) : (
        <section className="card">
          <Empty>The odds, veto lab, role duels and maps appear once both teams are decided and on record.</Empty>
        </section>
      )}
    </Page>
  );
}

// One fact in the hero's strip.
function Fact({ label, children }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

// Who wins, on one screen: the teams either side of the hundred dots, then the facts behind the number. A finished
// match carries its score beside the logos and its maps in the strip.
function Hero({ a }) {
  const { match, prediction: pr } = a;
  const [t1 = { name: "TBD" }, t2 = { name: "TBD" }] = teamsOf(a);
  const top = pr?.scores[0];
  const final = match.state === "final" && match.score;
  const lead = final ? match.score[0] - match.score[1] : 0;
  const winner = lead > 0 ? t1 : lead < 0 ? t2 : null; // a best-of-two can end level
  const games = final ? (a.series1?.find((s) => s.id === match.id)?.games ?? []) : [];
  const checks = pr?.checks ?? {};
  const missing = [
    [checks.rating, "Elo for both teams"],
    [checks.lineups, "90-day stats for both lineups"],
    [checks.maps, "8+ recent maps per team"],
    [checks.market, "bookmaker odds"],
  ].flatMap(([ok, label]) => (ok ? [] : label));
  const side = (n, team, series) => ({ side: n, team, series, score: match.score?.[n - 1], lost: winner && winner !== team });
  // Refresh about as often as our copy of the match changes: every minute when live, hourly days ahead.
  const left = (match.time ?? Infinity) - Date.now();
  const every = match.state === "live" ? 60 : left < 36e5 ? 120 : left < 864e5 ? 600 : 3600;

  return (
    <section className={`card mhero${pr ? " arena" : ""}`} style={pr && { "--p": pr.p * 100 }}>
      <div className="mhero-bar">
        <Link href={match.eventId ? `/event/${match.eventId}` : "/events"} prefetch={false} className="row">
          <Logo src={match.eventIcon} size={24} />
          <span>
            <b>{match.event}</b> {match.series}
          </span>
        </Link>
        <h1 className="match-title">
          {t1.name} <span>vs</span> {t2.name} <small>{match.state === "final" ? "Result & stats" : "Prediction & odds"}</small>
        </h1>
        <span className="row wrapflex">
          {match.time && <LocalTime ts={match.time} />}
          <span className="row">
            <span className="chip">Bo{match.bo}</span>
            {match.patch && <span className="chip">{match.patch}</span>}
          </span>
        </span>
      </div>
      <div className="versus">
        <TeamSide {...side(1, t1, a.series1)} />
        {pr ? <Sim p={pr.p} scores={pr.scores} t1={{ tag: t1.tag }} t2={{ tag: t2.tag }} /> : <span className="vs">vs</span>}
        <TeamSide {...side(2, t2, a.series2)} />
      </div>
      <dl className="facts">
        {match.state === "live" && (
          <Fact label="Right now">
            <span className="live-dot" /> Live now
          </Fact>
        )}
        {match.state === "upcoming" && match.time && (
          <Fact label="Starts in">
            <Countdown ts={match.time} />
          </Fact>
        )}
        {final && (
          <Fact label="Result">
            {winner ? `${winner.tag ?? winner.name} won ${Math.max(...match.score)}–${Math.min(...match.score)}` : `Draw, ${match.score.join("–")}`}
          </Fact>
        )}
        {games.map((g) => (
          <Fact key={g.map} label={g.map}>
            <span className={g.rf > g.ra ? "t1" : "t2"}>{scoreText(`${g.rf}-${g.ra}`, t1, t2)}</span>
          </Fact>
        ))}
        {pr && match.state !== "final" && (
          <Fact label="The call">
            <Grade p={pr.p} />
          </Fact>
        )}
        {pr?.score && (
          <Fact label="Before map one">
            {(pr.before >= 0.5 ? t1 : t2).tag} {pct(Math.max(pr.before, 1 - pr.before))}
          </Fact>
        )}
        {top && (
          <Fact label="Most likely score">
            {scoreText(top.score, t1, t2)} <small>{pct(top.prob)}</small>
          </Fact>
        )}
        {pr?.market != null && !pr.score && (
          <Fact label={`${t1.tag} to win`}>
            {pct(pr.model)} <small>model</small> {pct(pr.market)} <small>market</small>
            {pr.split && (
              <small className="ink" style={{ "--c": "var(--orange)", display: "block" }}>
                Model and market disagree
              </small>
            )}
          </Fact>
        )}
        {pr && (
          <Fact label="Data confidence">
            <span className="ink" style={{ "--c": pr.confidence === "High" ? "var(--win)" : pr.confidence === "Medium" ? "var(--yellow)" : "var(--loss)" }}>
              {pr.confidence}
            </span>
            <small style={{ display: "block" }}>{missing.length ? `Missing: ${missing.join(", ")}` : "Elo, stats, maps and odds are in"}</small>
          </Fact>
        )}
        {pr && <Fact label="Map veto">{pr.vetoKnown ? "Announced" : "Predicted"}</Fact>}
      </dl>
      {match.state === "final" && pr && <span className="chip facts-note">Odds computed from today&apos;s data, after the result</span>}
      {match.state !== "final" && (
        <div className="facts-note">
          <div className="row wrapflex">
            <AutoRefresh at={Date.now()} every={every} />
            {pr && match.state === "upcoming" && <Moved id={match.id} p={pr.p} a={t1.tag} b={t2.tag} />}
          </div>
        </div>
      )}
    </section>
  );
}

// Bookmaker prices against our estimate, with stakes sized by Kelly and fair prices for other markets.
function Desk({ a, track }) {
  const { match, prediction: pr, team1: t1, team2: t2, record } = a;
  const warnings = [
    t1.rating >= ELITE &&
      t2.rating >= ELITE &&
      `Both teams are ${ELITE}+ Elo. In backtests the model calls ${record ? pct(record.elite.accuracy) : "little more than half"} of these, close to a coin flip.`,
    pr.confidence === "Low" && "Low data confidence: some inputs are missing (listed at the top of the page).",
    pr.split && "The model and the bookmakers pick different favourites.",
    !match.books?.length && "No bookmaker prices on VLR yet. The fair prices below are the prices to beat when they appear.",
    track?.ours.roi < 0 &&
      `Our 3%+ edges lost ${pct(-track.ours.roi)} of their stakes over ${track.ours.bets} bets on the ${track.n} latest priced matches: lately the bookmakers have been the sharper forecaster.`,
  ].filter(Boolean);
  const margins = (match.books ?? []).map((b) => Math.round(margin(b.odds) * 100));
  const [least, most] = [Math.min(...margins), Math.max(...margins)];
  return (
    <section id="betting" className="card reveal">
      <CardHead
        icon={<CircleDollarSign size={18} />}
        color="var(--yellow)"
        title="Betting desk"
        info="Our estimate is the model pooled with the bookmakers' consensus, as in the headline. Expected return compares it with the best price on offer; stakes are a fraction of the Kelly stake, capped at 3% of your bankroll. Bankroll and stake size stay in this browser."
      />
      <BettingDesk
        matchId={match.id}
        event={match.event}
        t1={{ tag: t1.tag, name: t1.name }}
        t2={{ tag: t2.tag, name: t2.name }}
        books={match.books ?? []}
        p={pr.p}
        model={pr.model}
        market={pr.market}
        scores={pr.scores}
        bo={pr.bo}
        warnings={warnings}
      />
      <div className="stack" style={{ gap: 8, marginTop: 20 }}>
        <p className="tiny muted">
          {record ? `The model calls ${pct(record.model.accuracy)} of winners on matches it never saw. ` : ""}
          {track?.ours.roi >= 0 &&
            `Our 3%+ edges returned ${signed(track.ours.roi * 100, 1)}% over ${track.ours.bets} bets on the ${track.n} latest priced matches. `}
          Whether its edges beat bookmakers is measured on the <Link href="/betting">Betting page</Link>.
          {margins.length > 0 &&
            ` The ${margins.length === 1 ? "bookmaker here keeps" : "bookmakers here keep"} a ${least === most ? least : `${least}–${most}`}% margin, which any edge has to clear first.`}
        </p>
        <Responsible />
      </div>
    </section>
  );
}

// After the match: the winner's pre-match price at each book, for checking a bet or the closing line.
function Closing({ a }) {
  const { closing } = a.match;
  const best = closing.reduce((x, c) => (c.odds > x.odds ? c : x));
  return (
    <section id="betting" className="card reveal">
      <CardHead icon={<CircleDollarSign size={18} />} color="var(--yellow)" title="Closing prices" />
      <p className="small muted">
        What the winner, {closing[0].team}, paid before the match. Best: <Odds value={best.odds} /> at {bookName(best.book)}.
      </p>
      <div className="prices">
        {closing.map((c) => (
          <div key={c.book} className="stat-tile">
            <span className="row small strong">
              {bookName(c.book)}
              {c === best && (
                <span className="chip" style={{ "--c": "var(--win)" }}>
                  best
                </span>
              )}
            </span>
            <b>
              <Odds value={c.odds} />
            </b>
            <span className="small muted">implies a {pct(1 / c.odds)} chance</span>
          </div>
        ))}
      </div>
      <p className="tiny muted">Implied chances include the bookmaker&apos;s margin, so they run a little high.</p>
    </section>
  );
}

// The call: who to pick, how far to trust it, and the case both ways (see decide in lib/decision).
function Call({ a }) {
  const { decision: d, prediction: pr, team1: t1, team2: t2 } = a;
  const { like, price } = d;
  const points = (f) => (
    <li key={f.key} className="case">
      <span>
        <b>{f.label}</b> <span className="muted">{f.detail}</span>
      </span>
      <b className={f.swing > 0 ? "win" : "loss"}>{signed(f.swing * 100, 1)}</b>
    </li>
  );
  return (
    <section id="call" className="card reveal">
      <CardHead
        icon={<Target size={18} />}
        color={sideColor(d.side)}
        title="The call"
        info="The pick is the side with the better odds. Its grade comes from the win chance alone: strong from 70%, lean from 60%, a toss-up under that. Past calls are ones made the same way: with bookmaker prices if this match has them, else on ratings alone. Points show how far each factor moves the odds."
      >
        <Grade p={d.p} />
      </CardHead>
      <div className="grid g2">
        <div className="stack" style={{ alignContent: "start" }}>
          <div>
            <span className="tiny muted strong">{d.grade.key === "tossup" ? "Slight edge" : "Pick"}</span>
            <b className={`display t${d.side} big`} style={{ display: "block", fontSize: "2rem" }}>
              {d.team.name}
            </b>
          </div>
          <div className="call-nums">
            <div className="stat-tile">
              <span className="tiny muted strong">Win chance</span>
              <b>{pct(d.p)}</b>
              {d.likely && <small className="tiny muted">likeliest win {scoreText(d.likely, t1, t2)}</small>}
            </div>
            <div className="stat-tile">
              <span className="tiny muted strong">Calls this firm</span>
              <b>{like.n ? `${pct(like.rate)} right` : "—"}</b>
              <small className="tiny muted">
                {like.n
                  ? `${like.won} of ${like.n} won; likely range ${pct(like.lo)}–${pct(like.hi)}`
                  : !pr.checks.rating
                    ? "only rated teams are graded"
                    : pr.score
                      ? "no record for mid-series odds"
                      : a.graded
                        ? "no past calls this firm"
                        : "track record still loading"}
              </small>
            </div>
            {d.tests.length > 0 && (
              <div className="stat-tile">
                <span className="tiny muted strong">What-ifs</span>
                <b>
                  {d.holds} of {d.tests.length}
                </b>
                <small className="tiny muted">still favour {d.team.tag}</small>
              </div>
            )}
            <div className="stat-tile">
              <span className="tiny muted strong">Fair price</span>
              <b>
                <Odds value={price.fair} />
              </b>
              <small className="tiny muted">
                {price.best ? (
                  <>
                    best on offer <Odds value={price.best.odds} /> at {bookName(price.best.book)}
                  </>
                ) : (
                  `no ${a.match.state === "live" ? "live" : "bookmaker"} prices`
                )}
              </small>
            </div>
          </div>
        </div>
        <div className="stack" style={{ gap: 16 }}>
          <div>
            <h3>Why {d.team.name}</h3>
            <ul className="cases">{d.reasons.length ? d.reasons.map(points) : <li className="muted">Nothing stands out: the sides look level.</li>}</ul>
          </div>
          <div>
            <h3>Why it could go wrong</h3>
            <ul className="cases">
              {d.doubts.map(points)}
              {d.risks.map((r) => (
                <li key={r} className="muted">
                  {r}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

// The pick's win chance if one thing were different. Bars start at 50%: right of it the pick still holds.
function StressTests({ a }) {
  const { decision: d, team1: t1, team2: t2 } = a;
  const rows = [
    ...d.tests,
    ...(d.nextMap
      ? [
          { label: `${d.team.tag} win map ${d.nextMap.n}`, p: d.nextMap.win },
          { label: `${d.team.tag} lose map ${d.nextMap.n}`, p: d.nextMap.lose },
        ]
      : []),
  ];
  if (!rows.length) return null;
  return (
    <section className="card reveal">
      <CardHead
        icon={<ShieldQuestion size={18} />}
        color="var(--yellow)"
        title="What if…"
        info="Each row changes one thing and recomputes the odds. A pick that survives most rows rests on several signals; one that flips depends on a single one."
      />
      <div className="why-row why-head">
        <p className="small muted">Each row changes one thing and works the odds out again.</p>
        <div className="why-ends">
          <b className="t1">◀ {t1.name}</b>
          <span>75%</span>
          <span>50–50</span>
          <span>75%</span>
          <b className="t2">{t2.name} ▶</b>
        </div>
        <span className="why-now muted">Change</span>
      </div>
      <ol className="tests">
        {rows.map((r) => {
          const p = d.side === 1 ? r.p : 1 - r.p; // team 1's chance
          const side = Math.abs(p - 0.5) < 0.005 ? 0 : p > 0.5 ? 1 : 2;
          const chance = side ? `${(side === 1 ? t1 : t2).tag} ${pct(Math.max(p, 1 - p))}` : "50–50";
          return (
            <li key={r.label} className="why-row">
              <b className="small">{r.label}</b>
              <Pull x={((p - 0.5) * 100) / 47} side={side} label={`${r.label}: ${chance}`}>
                {chance}
              </Pull>
              <span className="why-now">{signed((r.p - d.p) * 100, 1)}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Factors({ a }) {
  const { prediction: pr, team1: t1, team2: t2, record } = a;
  const core = record?.core ?? CORE;
  const info = `Starts at 50–50; each factor moves the odds in turn. Rating: VLR Elo rescaled by the backtest (×${core.a}), plus an edge for a team in its region's top 10, or from 1800 Elo up, over one that's neither. Roles: ${WEIGHTS.players} log-odds per σ. Head-to-head: last 12 months, shrunk. Maps: exact series maths, once the real veto is out. Market: ${pct(WEIGHTS.market)} log-odds pool with the margin-free bookmaker consensus, or the consensus alone if VLR hasn't rated a team.`;
  return (
    <section className="card reveal">
      <CardHead icon={<Sigma size={18} />} title="Why this number" info={info} />
      <Why factors={pr.factors} t1={{ tag: t1.tag, name: t1.name }} t2={{ tag: t2.tag, name: t2.name }} />
    </section>
  );
}

// The walk's line for a single pull: a knot drawn from the middle toward the side that's ahead. x runs from −1 to 1,
// positive for team 1; side 0 is too close to call.
function Pull({ x, side, label, children }) {
  return (
    <div
      className="pull"
      role="img"
      aria-label={label}
      style={{ "--from": 50, "--to": 50 - Math.max(-1, Math.min(1, x)) * 47, "--c": side ? `var(--t${side})` : "var(--dim)" }}
    >
      <i className="pull-trail" />
      <i className="pull-dot" />
      <b className={`pull-by ${side ? `t${side}` : "muted"}`} data-left={x > 0 ? "" : undefined}>
        {children}
      </b>
    </div>
  );
}

const FULL_PULL = 1.5; // σ between two role scores that takes the knot to the end of the rope
const gapOf = ({ a, b }) => (a?.roleZ != null && b?.roleZ != null ? a.roleZ - b.roleZ : null);
const duelSide = (gap) => (Math.abs(gap) < 0.15 ? 0 : gap > 0 ? 1 : 2);

function Duels({ a, players }) {
  const { prediction: pr, team1: t1, team2: t2 } = a;
  const gaps = pr.pairs.map(gapOf).filter((g) => g != null);
  const won = (side) => gaps.filter((g) => duelSide(g) === side).length;
  const edge = playerEdge(pr.pairs);
  const swing = pr.factors.find((f) => f.key === "players")?.swing;
  const sum = edge != null && `${edge > 0 ? t1.tag : t2.tag} +${Math.abs(edge).toFixed(2)}σ per role on average`;
  return (
    <>
      <CardHead
        icon={<Swords size={18} />}
        color="var(--orange)"
        title="Role duels"
        info="Players are paired by role, best against best. The role score weighs each stat for what the role is for: duelists on first kills, initiators on assists and KAST, controllers on staying alive, sentinels on not dying first. σ is one standard deviation of that score among every pro of the role over 90 days."
      />
      {pr.pairs.length ? (
        <>
          {gaps.length > 0 && (
            <>
              <div className="match-tally">
                <span>
                  <b className="t1 big">{won(1)}</b> {t1.name}
                </span>
                <span className="small muted">{won(0) ? `${won(0)} even` : "none even"}</span>
                <span>
                  {t2.name} <b className="t2 big">{won(2)}</b>
                </span>
              </div>
              <p className="small muted center">
                Every knot is pulled toward the stronger player; the end of a rope is a {FULL_PULL}σ gap. Below it, bar length = percentile within the role.
              </p>
            </>
          )}
          {pr.pairs.map((pair, i) => (
            <Duel key={i} pair={pair} peers={ROLES.includes(pair.role) ? players.filter((p) => p.role === pair.role) : players} />
          ))}
          {sum && (
            <div className="duel duel-sum">
              <b className="display">Together</b>
              <Pull x={edge / FULL_PULL} side={duelSide(edge)} label={sum}>
                {signed(Math.abs(edge), 2)}σ
              </Pull>
              <p className="small">
                {sum}.{" "}
                {swing != null && (
                  <>
                    That moves <a href="#why">the chance</a> by {Math.abs(swing * 100).toFixed(1)} pts.
                  </>
                )}
              </p>
            </div>
          )}
        </>
      ) : (
        <Empty>The duels appear once both lineups are on record.</Empty>
      )}
    </>
  );
}

function DuelPlayer({ p, side }) {
  if (!p) return <div className="small muted">No player listed</div>;
  return (
    <Link href={`/player/${p.id}`} prefetch={false} className="duel-player">
      <span className="avatar" style={{ "--c": sideColor(side) }}>
        <ViewTransition name={`player-${p.id}`} share="morph" default="none">
          <Face photo={p.photo} agent={p.agents?.[0]?.agent} size={64} />
        </ViewTransition>
      </span>
      <span>
        <b className="display ellipsis">{p.name}</b>
        <span className="row">
          {p.agents?.slice(0, 3).map((ag) => (
            <Agent key={ag.agent} name={ag.agent} size={22} title={`${ag.agent} · ${ag.pct}%`} />
          ))}
        </span>
        {p.rating != null && p.rolePct != null && (
          <span className="row small" title={`Role score, a percentile among ${p.role === "Flex" ? "all pros" : `${p.role.toLowerCase()}s`}`}>
            <b className="ink" style={{ "--c": ROLE_META[p.role]?.color }}>
              {p.rolePct}
            </b>
            <TierBadge score={p.rolePct} />
          </span>
        )}
      </span>
    </Link>
  );
}

function Duel({ pair, peers }) {
  const { a, b, role } = pair;
  const gap = gapOf(pair);
  const side = duelSide(gap);
  const size = Math.abs(gap);
  const verdict = side ? `${(side === 1 ? a : b).name} has a ${size < 0.5 ? "slight" : size < 1 ? "clear" : "big"} edge` : "Even";
  const keys = ROLES.includes(role) ? roleStats(role) : ["rating", "acs", "kast", "adr", "kpr"];
  const percentile = (key, v) => {
    if (v == null) return null;
    const flip = (ROLE_WEIGHTS[role]?.[key] ?? 1) < 0;
    const xs = peers.map((p) => p[key]).filter((x) => x != null);
    return Math.round((100 * (xs.filter((x) => (flip ? x > v : x < v)).length + xs.filter((x) => x === v).length / 2)) / (xs.length || 1));
  };
  return (
    <div className="duel">
      <DuelPlayer p={a} side={1} />
      <div className="duel-rope">
        <div className="row">
          <RoleChip role={role} />
          {gap != null ? <b className={side ? `t${side}` : "muted"}>{verdict}</b> : <span className="small muted">No stats to compare yet</span>}
        </div>
        {gap != null && (
          <Pull x={gap / FULL_PULL} side={side} label={`${verdict}, ${size.toFixed(2)}σ apart`}>
            {signed(size, 2)}σ
          </Pull>
        )}
        {a?.rating != null && b?.rating != null && (
          <div className="duel-stats">
            {keys.map((key) => {
              const [name, format] = STAT_LABELS[key];
              const [pa, pb] = [percentile(key, a[key]), percentile(key, b[key])];
              return (
                <div
                  key={key}
                  style={{ "--a": pa ?? 0, "--b": pb ?? 0 }}
                  data-best={pa == null || pb == null || pa === pb ? undefined : pa > pb ? 1 : 2}
                  title={`${name}, percentile within the role: ${pa ?? "no number"} vs ${pb ?? "no number"}`}
                >
                  <span>{format(a[key])}</span>
                  <em>{name}</em>
                  <span>{format(b[key])}</span>
                  <i />
                </div>
              );
            })}
          </div>
        )}
      </div>
      <DuelPlayer p={b} side={2} />
    </div>
  );
}

// One team on one map: its record, the rounds it won, what the model counts them as (share: pulled toward the team's
// average) and the composition it leans on there.
function MapSide({ rec, share }) {
  if (!rec) return <div className="map-side small muted">not played lately</div>;
  const rounds = rec.rf + rec.ra;
  return (
    <div className="map-side">
      <span title={`Won ${rec.rf} of ${rounds} rounds`}>
        <b className="display">
          {rec.w}–{rec.l}
        </b>{" "}
        <span className="small muted">{pct(rec.rf / (rounds || 1))} of rounds</span>
      </span>
      <span className="tiny dim">counts as {pct(share)}</span>
      <span className="row">
        {topComp(rec)?.agents.map((ag) => (
          <Agent key={ag} name={ag} size={22} />
        ))}
      </span>
    </div>
  );
}

const FULL_EDGE = 15; // points on one map that take the knot to the end of the line

function Maps({ a, assets }) {
  const { prediction: pr, team1: t1, team2: t2 } = a;
  const tag = (side) => (side === 1 ? t1.tag : t2.tag);
  return (
    <>
      <CardHead
        icon={<MapIcon size={18} />}
        color="var(--orange)"
        title="Map by map"
        info="Each team's last 120 days on every map in the pool (its latest 40 maps at most), the edge the model reads from it, and the composition they lean on there. The edge is what the map alone is worth, in points of win chance on that map, on top of how strong the teams are. A few maps say little, so the model first pulls each team's share of rounds toward its average: that's what it counts as."
      />
      {pr.pool.length ? (
        <>
          <div className="maprow maprow-head">
            <p className="small muted">
              Last 120 days, from {t1.tag}&apos;s best map to {t2.tag}&apos;s.
            </p>
            <div className="pull-ends">
              <b className="t1">◀ {t1.name}</b>
              <span className="small muted">even</span>
              <b className="t2">{t2.name} ▶</b>
            </div>
          </div>
          <ol>
            {pr.pool
              .toSorted((x, y) => y.edge - x.edge)
              .map((m) => {
                const step = pr.steps.find((s) => s.map === m.map);
                const edge = (sigmoid(m.edge) - 0.5) * 100;
                const side = Math.abs(edge) < 1 ? 0 : edge > 0 ? 1 : 2;
                const worth = side ? `+${Math.abs(edge).toFixed(0)} ${tag(side)}` : "even";
                return (
                  <li key={m.map} className="maprow">
                    <div className="maptile">
                      <MapArt src={assets.maps[m.map]?.splash} />
                      {step && (
                        <span className="stamp" data-action={step.action} style={{ "--c": sideColor(step.team) }}>
                          {pr.vetoKnown ? "" : "Model: "}
                          {step.team ? `${tag(step.team)} ${step.action}` : "decider"}
                        </span>
                      )}
                      <h4 className="display">{m.map}</h4>
                    </div>
                    <MapSide rec={m.r1} share={m.s1} />
                    <Pull x={edge / FULL_EDGE} side={side} label={`${m.map}: ${worth}`}>
                      {worth}
                    </Pull>
                    <MapSide rec={m.r2} share={m.s2} />
                  </li>
                );
              })}
          </ol>
        </>
      ) : (
        <Empty>Neither team has a map on record in the last 120 days.</Empty>
      )}
    </>
  );
}

function FormCard({ a }) {
  const sides = [
    { team: a.team1, list: a.series1.slice(0, 10), color: "var(--t1)" },
    { team: a.team2, list: a.series2.slice(0, 10), color: "var(--t2)" },
  ];
  // A new lineup's first matches have no Elo on VLR.
  const rated = (team) => team.history.filter((h) => h.rating).slice(-40);
  const series = sides.map(({ team, color }) => eloLine({ ...team, history: rated(team) }, color)).filter((s) => s.points.length > 1);
  return (
    <section className="card reveal">
      <CardHead
        icon={<TrendingUp size={18} />}
        color="var(--mint)"
        title="Form & Elo"
        info="Both teams' VLR Elo over their last 40 rated matches. Slide along the chart to compare at any date."
      />
      <div className="recent">
        {series.length ? <EloChart series={series} height={240} /> : <Empty>No rated matches yet.</Empty>}
        {sides.map(({ team, list, color }) => (
          <div key={team.id} className="recent-team" style={{ "--c": color }}>
            <b className="ink">{team.name}</b>
            {team.rating ? (
              <p className="small muted">
                <b className="display">{team.rating}</b> Elo,{" "}
                {team.seen ? (
                  "the last one seen"
                ) : (
                  <>
                    <b className={team.momentum >= 0 ? "win" : "loss"}>{signed(team.momentum)}</b> over the last 5
                  </>
                )}
              </p>
            ) : (
              <p className="small muted">Unrated</p>
            )}
            <Form series={list} />
            <p className="small muted">
              {list.length ? `Won ${list.filter((x) => x.win).length} of the last ${list.length}, newest first` : "No recent series"}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

const FULL_MARGIN = 7; // maps; a 3–0, the widest win, stops halfway so its score fits beside it on a phone too

function H2H({ a }) {
  const { match, team1: t1, team2: t2, meetings } = a;
  const list = match.h2h.filter((m) => m.s1 != null && m.s2 != null);
  const counts = (m) => meetings.includes(m); // the last 12 months, the only ones the model uses
  const n = list.filter(counts).length;
  const swing = a.prediction.factors.find((f) => f.key === "h2h")?.swing ?? 0;
  return (
    <section className="card reveal">
      <CardHead
        icon={<ArrowLeftRight size={18} />}
        color="var(--orange)"
        title="Head-to-head"
        info="Every meeting VLR lists. Only the last 12 months feed the model, shrunk toward even."
      />
      {list.length ? (
        <div className="h2h">
          <div className="h2h-top">
            <div className="match-tally">
              <span>
                <b className="t1 big">{list.filter((m) => m.s1 > m.s2).length}</b> {t1.tag}
              </span>
              <span className="small muted">{list.length === 1 ? "1 meeting" : `${list.length} meetings`}</span>
              <span>
                {t2.tag} <b className="t2 big">{list.filter((m) => m.s1 < m.s2).length}</b>
              </span>
            </div>
            <p className="small muted">
              {n
                ? `The model counts the ${n === 1 ? "one" : n} from the last 12 months, shrunk toward even${n < 4 ? " because that's a small sample" : ""}: ${
                    Math.abs(swing) < 0.0005 ? "no change to the chance" : `${(Math.abs(swing) * 100).toFixed(1)} pts toward ${swing > 0 ? t1.name : t2.name}`
                  }.`
                : "None is from the last 12 months, so the model leaves them out."}
              {n < list.length && n > 0 && " Hollow dots are older and don't count."}
            </p>
          </div>
          <div>
            <div className="pull-ends">
              <b className="t1">◀ {t1.name} won</b>
              <span />
              <b className="t2">{t2.name} won ▶</b>
            </div>
            <ol>
              {list.map((m) => {
                const margin = m.s1 - m.s2;
                const score = margin ? scoreText(`${m.s1}-${m.s2}`, t1, t2) : `${m.s1}–${m.s2}`;
                const games = a.series1.find((x) => x.id === m.id)?.games ?? [];
                return (
                  <li key={m.id} data-old={counts(m) ? undefined : ""}>
                    <Link href={`/match/${m.id}`} prefetch={false}>
                      <span className="small muted">
                        {shortDate(m.date)} ’{String(new Date(m.date).getUTCFullYear()).slice(2)}
                      </span>
                      <span className="small">
                        <b>{m.event}</b>
                        <small>
                          {games.map((g) => (
                            <span key={g.map}>
                              {g.map} {g.rf}–{g.ra}
                            </span>
                          ))}
                        </small>
                      </span>
                      <Pull x={margin / FULL_MARGIN} side={margin > 0 ? 1 : margin < 0 ? 2 : 0} label={score}>
                        {score}
                      </Pull>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      ) : (
        <Empty>No previous meetings on record.</Empty>
      )}
    </section>
  );
}
