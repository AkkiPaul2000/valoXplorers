import { notFound } from "next/navigation";
import { ViewTransition } from "react";
import { ArrowLeftRight, FlaskConical, ListOrdered, Map as MapIcon, RectangleEllipsis, ShieldQuestion, Sigma, Swords, Target, TrendingUp } from "lucide-react";
import { getAnalysis, getGameAssets, getUpdated } from "@/lib/data";
import { ROLE_WEIGHTS, ROLES, WEIGHTS, playerEdge, pts, sigmoid } from "@/lib/model";
import Sim from "@/components/Sim";
import VetoLab from "@/components/VetoLab";
import Why from "@/components/Why";
import {
  Agent,
  CardHead,
  Crumbs,
  Empty,
  Face,
  Form,
  Grade,
  JsonLd,
  Logo,
  MapArt,
  Page,
  ROLE_META,
  RoleChip,
  STAT_LABELS,
  SubNav,
  TeamSide,
  TierBadge,
  eloLine,
  pct,
  roleStats,
  shortDate,
  signed,
} from "@/components/ui";
import { AutoRefresh, Countdown, EloChart, Link, LocalTime } from "@/components/widgets";
import { COPY, LIVE_NOW, absolute, pageMeta } from "@/lib/site";

const TBD = { name: "TBD", tag: "TBD" };
const teamsOf = (a) => [a.team1 ?? a.match.teams[0] ?? TBD, a.team2 ?? a.match.teams[1] ?? TBD];
const day = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

// One sentence for search results and link previews, from the same numbers as the page.
function summary(a) {
  const { match, prediction: pr } = a;
  const [t1, t2] = teamsOf(a);
  const where = [match.event, match.series].filter(Boolean).join(", ");
  const when = day(match.time);
  if (match.state === "final") {
    return `${t1.name} ${match.score[0]}–${match.score[1]} ${t2.name} at ${where} (${when}): scoreboard, every round, role duels, form and head-to-head.`;
  }
  if (!pr) return `${t1.name} vs ${t2.name} at ${where}, ${when}: preview, form and head-to-head.`;
  const fav = pr.p >= 0.5 ? t1 : t2;
  return `${t1.name} vs ${t2.name} prediction for ${where}, ${when}: ${fav.name} ${pct(Math.max(pr.p, 1 - pr.p))} to win${a.decision.likely ? `, most likely ${scoreText(a.decision.likely, t1, t2)}` : ""}. Map veto, role duels, form and head-to-head.`;
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const a = await getAnalysis(id);
  if (!a) return pageMeta({ title: "Valorant match", description: "Pro Valorant match preview and prediction.", path: `/match/${id}`, noindex: true });
  const [t1, t2] = teamsOf(a);
  return pageMeta({
    title: `${t1.name} vs ${t2.name} ${a.match.state === "final" ? "result & stats" : "prediction & preview"}`,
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
    image: absolute(COPY ? "/share.png" : `/match/${id}/opengraph-image`),
    startDate: new Date(match.time).toISOString(),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
    location: { "@type": "VirtualLocation", url: match.stream ?? absolute(`/match/${id}`) },
    competitor: teamsOf(a).map((t) => ({
      "@type": "SportsTeam",
      name: t.name,
      ...(t.logo && { logo: t.logo }),
      ...(t.id && { url: absolute(`/team/${t.id}`) }),
    })),
    superEvent: { "@type": "SportsEvent", name: match.event, url: absolute(`/event/${match.eventId}`) },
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
  const [a, assets] = await Promise.all([getAnalysis(id), getGameAssets()]);
  if (!a) notFound();
  const pr = a.prediction;
  const [t1, t2] = teamsOf(a);

  return (
    <Page>
      <Crumbs
        items={[
          ["Home", "/"],
          ["Matches", "/matches"],
          [a.match.event, `/event/${a.match.eventId}`],
          [`${t1.name} vs ${t2.name}`, `/match/${id}`],
        ]}
      />
      <JsonLd data={matchLd(a, id)} />
      <Hero a={a} />
      {pr ? (
        <>
          <SubNav
            label="Match sections"
            items={[
              ...(a.match.games.length ? [["played", a.match.state === "final" ? "Scoreboard" : "The score"]] : []),
              ...(a.match.state === "final" ? [] : [["call", "The call"]]),
              ["why", "Why this number"],
              ...(pr.score ? [] : [["veto", "Veto lab"]]),
              ["duels", "Role duels"],
              ["maps", "Maps"],
              ["form", "Form & H2H"],
            ]}
          />
          {a.match.games.length > 0 && <Played a={a} />}
          {a.match.state !== "final" && <Call a={a} />}
          <div id="why" className="stack">
            <Factors a={a} />
            {a.match.state !== "final" && <StressTests a={a} />}
          </div>
          {!pr.score && (
            <section id="veto" className="card reveal">
              <CardHead
                icon={<FlaskConical size={18} />}
                color="var(--orange)"
                title="Veto lab"
                info="Ban and pick maps in turn and watch the win chance react. Each map's chance comes from the same model as the headline number. The steps you haven't played yet are the model's guess."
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
            <Duels a={a} />
          </section>
          <section id="maps" className="card reveal">
            <Maps a={a} assets={assets} />
          </section>
          <Sides a={a} />
          <div id="form" className="stack">
            <FormCard a={a} />
            <H2H a={a} />
          </div>
        </>
      ) : (
        <>
          {a.match.games.length > 0 && <Played a={a} />}
          <section className="card">
            <Empty>
              {a.team1
                ? "A best of two can end 1–1, and our model only knows winners, so there's no win chance here."
                : "The win chance, veto lab, role duels and maps appear once both teams are decided."}
            </Empty>
          </section>
        </>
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

// Who wins, on one screen: the teams either side of the hundred dots, then the facts behind the number. Once it's on, the
// score stands beside the logos and the maps in the strip.
async function Hero({ a }) {
  const { match, prediction: pr } = a;
  const [t1, t2] = teamsOf(a);
  const likely = pr?.scores.find((s) => s.score === a.decision.likely);
  const final = match.state === "final";
  const winner = [t1, t2][match.winner ?? 2];
  const checks = pr?.checks ?? {};
  const missing = [
    [checks.rating, "a rating for both teams"],
    [checks.lineups, "90-day numbers for both lineups"],
    [checks.maps, "8+ recent maps per team"],
  ].flatMap(([ok, label]) => (ok ? [] : label));
  const side = (n, team, series) => ({ side: n, team, series, score: match.score?.[n - 1], lost: winner && winner !== team });

  return (
    <section className={`card mhero${pr ? " arena" : ""}`} style={pr && { "--p": pr.p * 100 }}>
      <div className="mhero-bar">
        <Link href={`/event/${match.eventId}`} prefetch={false} className="row">
          <Logo src={match.eventIcon} size={24} />
          <span>
            <b>{match.event}</b> {match.series}
          </span>
        </Link>
        <h1 className="match-title">
          {t1.name} <span>vs</span> {t2.name}{" "}
          <small>{final ? "Result & stats" : match.state === "live" ? "Live score & prediction" : "Prediction & preview"}</small>
        </h1>
        <span className="row wrapflex">
          <LocalTime ts={match.time} />
          <span className="chip">Bo{match.bo}</span>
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
            <span className="live-dot" /> {LIVE_NOW}{" "}
            {match.stream && !COPY && (
              <small>
                <a href={match.stream} target="_blank" rel="noopener noreferrer" className="strong">
                  Watch
                </a>
              </small>
            )}
          </Fact>
        )}
        {match.state === "upcoming" && (
          <Fact label="Starts in">
            <Countdown ts={match.time} />
          </Fact>
        )}
        {final && winner && (
          <Fact label="Result">
            {winner.tag} won {Math.max(...match.score)}–{Math.min(...match.score)}
          </Fact>
        )}
        {match.games.map((g) => (
          <Fact key={g.map} label={g.final ? g.map : `${g.map}, now`}>
            <span className={g.score[0] === g.score[1] ? undefined : g.score[0] > g.score[1] ? "t1" : "t2"}>{scoreText(g.score.join("-"), t1, t2)}</span>
          </Fact>
        ))}
        {pr && !final && (
          <Fact label="The call">
            <Grade p={pr.p} />
          </Fact>
        )}
        {pr?.score && (
          <Fact label="Before map one">
            {(pr.before >= 0.5 ? t1 : t2).tag} {pct(Math.max(pr.before, 1 - pr.before))}
          </Fact>
        )}
        {likely && !final && (
          <Fact label="Likeliest win">
            {scoreText(likely.score, t1, t2)} <small>{pct(likely.prob)}</small>
          </Fact>
        )}
        {pr && (
          <Fact label="Data confidence">
            <span className="ink" style={{ "--c": pr.confidence === "High" ? "var(--win)" : pr.confidence === "Medium" ? "var(--yellow)" : "var(--loss)" }}>
              {pr.confidence}
            </span>
            <small style={{ display: "block" }}>{missing.length ? `Missing: ${missing.join(", ")}` : "Ratings, lineups and maps are in"}</small>
          </Fact>
        )}
        {pr && <Fact label="Map veto">{pr.vetoKnown ? "Announced" : "Predicted"}</Fact>}
      </dl>
      {final && pr && <span className="chip facts-note">The chance is the one from before the match, worked out from what was known then</span>}
      {!final && (
        <div className="facts-note">
          <div className="row wrapflex">
            <AutoRefresh at={await getUpdated()} />
          </div>
        </div>
      )}
    </section>
  );
}

// Every round of a map in order, on the line of the team that won it. The gaps are half-time and the start of overtime.
const gaps = (i) => (i >= 12) + (i >= 24);
function Rounds({ game, teams, cols }) {
  const { map, score, rounds } = game;
  const won = [0, 0];
  return (
    <li>
      <b className="display">{map}</b>
      <div
        className="strip"
        style={{ "--n": cols }}
        role="img"
        aria-label={`${map}: ${teams.map((t, i) => `${t.name} ${score[i]}, ${[...rounds].filter((r) => r === "AB"[i]).length} of them attacking`).join("; ")}`}
      >
        {teams.map((t, i) => (
          <b key={t.id} className={`t${i + 1}`} style={{ gridArea: `${i + 1} / 1` }}>
            {t.tag}
          </b>
        ))}
        {[...rounds].map((r, i) => {
          const side = /a/i.test(r) ? 0 : 1;
          const defended = r === r.toLowerCase();
          won[side] += 1;
          return (
            <i
              key={i}
              data-side={side + 1}
              data-defended={defended ? "" : undefined}
              style={{ gridArea: `${side + 1} / ${i + 2 + gaps(i)}` }}
              title={`Round ${i + 1}: ${teams[side].tag} won ${defended ? "defending" : "attacking"}, ${won.join("–")}`}
            />
          );
        })}
        {score.map((n, i) => (
          <b key={i} className="display" style={{ gridArea: `${i + 1} / -2` }}>
            {n}
          </b>
        ))}
      </div>
    </li>
  );
}

// What has been played: every round of every map, and what each player did.
function Played({ a }) {
  const { match, team1: t1, team2: t2, board } = a;
  const cols = Math.max(24, ...match.games.map((g) => g.rounds.length));
  return (
    <section id="played" className="card reveal">
      <CardHead
        icon={<RectangleEllipsis size={18} />}
        color="var(--mint)"
        title={match.state === "final" ? "Round by round" : "Round by round, so far"}
        info="One dot per round, on the line of the team that won it. The gap is half-time, when they switch sides."
      />
      <ol className="rounds">
        {match.games.map((g) => (
          <Rounds key={g.map} game={g} teams={[t1, t2]} cols={cols + gaps(cols - 1)} />
        ))}
      </ol>
      <p className="small muted rounds-key">
        <i /> won attacking <i data-defended="" /> won defending
      </p>
      {match.unsure && <p className="small muted">GRID marks this match&apos;s data as not fully accurate, so single numbers can be off.</p>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Player</th>
              <th>Agents</th>
              <th className="num">Rating</th>
              <th className="num">K–D–A</th>
              {BOARD.map((key) => (
                <th key={key} className="num">
                  {STAT_LABELS[key][0]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {board.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link href={`/player/${p.id}`} prefetch={false} className="row">
                    <Logo src={p.teamLogo} size={20} alt={p.team} />
                    <b className={`t${p.side + 1}`}>{p.name}</b>
                  </Link>
                </td>
                <td>
                  <span className="row" style={{ gap: 4 }}>
                    {p.agents.map((ag) => (
                      <Agent key={ag} name={ag} size={22} />
                    ))}
                  </span>
                </td>
                <td className="num strong">{p.rating?.toFixed(2) ?? "–"}</td>
                <td className="num">
                  {p.k}–{p.d}–{p.a}
                </td>
                {BOARD.map((key) => (
                  <td key={key} className="num">
                    {STAT_LABELS[key][1](p[key])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
const BOARD = ["adr", "kas", "fkpr"];

// The call: who's ahead, how far to trust it, and the case both ways (see decide in lib/decision).
function Call({ a }) {
  const { decision: d, team1: t1, team2: t2 } = a;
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
        info="The favourite is the side with the better chance. Its grade comes from that alone: clear from 70%, slight from 60%, a toss-up under that. Points show how far each factor moves the chance."
      >
        <Grade p={d.p} />
      </CardHead>
      <div className="grid g2">
        <div className="stack" style={{ alignContent: "start" }}>
          <div>
            <span className="tiny muted strong">{d.grade.key === "tossup" ? "Slight edge" : "Favourite"}</span>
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
              <span className="tiny muted strong">Rating gap</span>
              <b>{t1.rating && t2.rating ? signed(d.team.rating - d.other.rating) : "—"}</b>
              <small className="tiny muted">{t1.rating && t2.rating ? `${d.team.rating} against ${d.other.rating} Elo` : "a team without a rating"}</small>
            </div>
            {d.tests.length > 0 && (
              <div className="stat-tile">
                <span className="tiny muted strong">What-ifs</span>
                <b>
                  {d.tests.filter((t) => t.p >= 0.5).length} of {d.tests.length}
                </b>
                <small className="tiny muted">still favour {d.team.tag}</small>
              </div>
            )}
            {d.nextMap && (
              <div className="stat-tile">
                <span className="tiny muted strong">If they lose map {d.nextMap.n}</span>
                <b>{pct(d.nextMap.lose)}</b>
                <small className="tiny muted">{pct(d.nextMap.win)} if they win it</small>
              </div>
            )}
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

// The favourite's win chance if one thing were different. Bars start at 50%: right of it, it's still the favourite.
function StressTests({ a }) {
  const { decision: d, team1: t1, team2: t2 } = a;
  if (!d.tests.length) return null;
  return (
    <section className="card reveal">
      <CardHead
        icon={<ShieldQuestion size={18} />}
        color="var(--yellow)"
        title="What if…"
        info="Each row changes one thing and works the chance out again. A favourite that survives most rows rests on several signals; one that flips depends on a single one."
      />
      <div className="why-row why-head">
        <p className="small muted">Each row changes one thing and works the chance out again.</p>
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
        {d.tests.map((r) => {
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
  const { prediction: pr, team1: t1, team2: t2 } = a;
  const info = `Starts at 50–50; each factor moves the chance in turn. Rating: the standard Elo formula. Roles: about ${pts(WEIGHTS.players)} points per σ. Head-to-head: the last 12 months, shrunk. Maps: exact series maths, once the real veto is out. Score: the maps won and the rounds on the one being played.`;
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

function Duels({ a }) {
  const { prediction: pr, team1: t1, team2: t2, peers } = a;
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
        info="Players are paired by role, best against best. The role score weighs each stat for what the role is for: duelists on first kills, initiators on assists, controllers on having a part in every round, sentinels on staying alive. σ is one standard deviation of that score among every pro of the role over 90 days."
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
            <Duel key={i} pair={pair} peers={ROLES.includes(pair.role) ? peers.filter((p) => p.role === pair.role) : peers} />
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
          <Face agent={p.agents[0]?.agent} name={p.name} size={64} />
        </ViewTransition>
      </span>
      <span>
        <b className="display ellipsis">{p.name}</b>
        <span className="row">
          {p.agents.slice(0, 3).map((ag) => (
            <Agent key={ag.agent} name={ag.agent} size={22} title={`${ag.agent} · ${ag.pct}%`} />
          ))}
        </span>
        {p.rolePct != null && (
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
  const percentile = (key, v) => {
    const flip = (ROLE_WEIGHTS[role]?.[key] ?? 1) < 0;
    const xs = peers.map((p) => p[key]);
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
            {roleStats(role).map((key) => {
              const [name, format] = STAT_LABELS[key];
              const [pa, pb] = [percentile(key, a[key]), percentile(key, b[key])];
              return (
                <div
                  key={key}
                  style={{ "--a": pa, "--b": pb }}
                  data-best={pa === pb ? undefined : pa > pb ? 1 : 2}
                  title={`${name}, percentile within the role: ${pa} vs ${pb}`}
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

// One team on one map: its record, the rounds it won, what the model counts them as (share: pulled toward usual, the team's
// average) and the composition it leans on there.
function MapSide({ rec, share, usual }) {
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
      <span className="tiny dim">
        counts as {pct(share)}, usually {pct(usual)}
      </span>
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
              Last 120 days, from {t1.tag}&apos;s best map to {t2.tag}&apos;s. The line compares how far each team is above or below its usual share.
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
                    <MapSide rec={m.r1} share={m.s1} usual={pr.rec1.share} />
                    <Pull x={edge / FULL_EDGE} side={side} label={`${m.map}: ${worth}`}>
                      {worth}
                    </Pull>
                    <MapSide rec={m.r2} share={m.s2} usual={pr.rec2.share} />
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

// Which side of the map each team wins its rounds on, over the same maps.
function Sides({ a }) {
  const { prediction: pr, team1: t1, team2: t2 } = a;
  const rows = [
    ["Attacking", "aw", "al"],
    ["Defending", "dw", "dl"],
    ["Pistol rounds", "pw", "pl"],
  ].map(([label, won, lost]) => ({ label, shares: [pr.rec1.sides, pr.rec2.sides].map((s) => s[won] / (s[won] + s[lost])) }));
  if (!rows.every((r) => r.shares.every(Number.isFinite))) return null;
  return (
    <section className="card reveal">
      <CardHead
        icon={<ListOrdered size={18} />}
        color="var(--violet)"
        title="Attack and defence"
        info="The share of rounds each team won on either side of the map in the last 120 days, and of the first round in each half, where both start with pistols. For reading only: the model goes by all rounds together."
      />
      <div className="why-row why-head">
        <p className="small muted">Share of rounds won in the last 120 days.</p>
        <div className="why-ends">
          <b className="t1">◀ {t1.name}</b>
          <span />
          <span>even</span>
          <span />
          <b className="t2">{t2.name} ▶</b>
        </div>
        <span className="why-now muted">Share</span>
      </div>
      <ol className="tests">
        {rows.map(({ label, shares: [x, y] }) => {
          const gap = Math.round(x * 100) - Math.round(y * 100);
          const side = gap > 0 ? 1 : gap < 0 ? 2 : 0;
          const words = side ? `+${Math.abs(gap)} ${(side === 1 ? t1 : t2).tag}` : "even";
          return (
            <li key={label} className="why-row">
              <b className="small">{label}</b>
              <Pull x={gap / FULL_SHARE} side={side} label={`${label}: ${pct(x)} to ${pct(y)}`}>
                {words}
              </Pull>
              <span className="why-now">
                {pct(x)}–{pct(y)}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
const FULL_SHARE = 20; // points between two shares that take the knot to the end of the line

function FormCard({ a }) {
  const sides = [
    { team: a.team1, list: a.series1.slice(0, 10), color: "var(--t1)" },
    { team: a.team2, list: a.series2.slice(0, 10), color: "var(--t2)" },
  ];
  const series = sides.map(({ team, color }) => eloLine(team, color)).filter((s) => s.points.length > 1);
  return (
    <section className="card reveal">
      <CardHead
        icon={<TrendingUp size={18} />}
        color="var(--mint)"
        title="Form & Elo"
        info="Both teams' Elo after every match we have of them, up to two years back. Slide along the chart to compare at any date."
      />
      <div className="recent">
        {series.length ? <EloChart series={series} height={240} /> : <Empty>No rated matches yet.</Empty>}
        {sides.map(({ team, list, color }) => (
          <div key={team.id} className="recent-team" style={{ "--c": color }}>
            <b className="ink">{team.name}</b>
            {team.rating ? (
              <p className="small muted">
                <b className="display">{team.rating}</b> Elo, <b className={team.momentum >= 0 ? "win" : "loss"}>{signed(team.momentum)}</b> over the last 5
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
  const { team1: t1, team2: t2, h2h: list, meetings } = a;
  const counts = (m) => meetings.includes(m); // the last 12 months, the only ones the model uses
  const n = list.filter(counts).length;
  const swing = a.prediction.factors.find((f) => f.key === "h2h")?.swing ?? 0;
  return (
    <section className="card reveal">
      <CardHead
        icon={<ArrowLeftRight size={18} />}
        color="var(--orange)"
        title="Head-to-head"
        info="Every meeting in the last two years. Only the last 12 months feed the model, shrunk toward even."
      />
      {list.length ? (
        <div className="h2h">
          <div className="h2h-top">
            <div className="match-tally">
              <span>
                <b className="t1 big">{list.filter((m) => m.win).length}</b> {t1.tag}
              </span>
              <span className="small muted">{list.length === 1 ? "1 meeting" : `${list.length} meetings`}</span>
              <span>
                {t2.tag} <b className="t2 big">{list.filter((m) => !m.win).length}</b>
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
                const margin = m.rf - m.ra;
                const score = scoreText(`${m.rf}-${m.ra}`, t1, t2);
                return (
                  <li key={m.id} data-old={counts(m) ? undefined : ""}>
                    <Link href={`/match/${m.id}`} prefetch={false}>
                      <span className="small muted">
                        {shortDate(m.date)} ’{String(new Date(m.date).getUTCFullYear()).slice(2)}
                      </span>
                      <span className="small">
                        <b>{m.event}</b>
                        <small>
                          {m.games.map((g) => (
                            <span key={g.map}>
                              {g.map} {g.rf}–{g.ra}
                            </span>
                          ))}
                        </small>
                      </span>
                      <Pull x={margin / FULL_MARGIN} side={margin > 0 ? 1 : 2} label={score}>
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
