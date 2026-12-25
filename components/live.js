// Server components that fetch as they render. Each sits behind a Suspense boundary, so a page shows
// its schedule straight away and every prediction or cover streams in on its own.
import { Suspense } from "react";
import { Link } from "./widgets";
import { getArticleCover, getListOdds, getMarketRecord, getResults, getUpcoming, isLive, known, safe, soon } from "@/lib/data";
import { kindOf } from "@/lib/news";
import { callsLike } from "@/lib/decision";
import { isRanked } from "@/lib/model";
import { ArrowRight, ArrowUpRight, Target } from "lucide-react";
import { Flag, Grade, Logo, Orb, ProbBar, SectionHead, pct, shortDate } from "./ui";
import { Filter, Photo, Poster } from "./widgets";

export const slug = (s = "") =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "x";
const named = (t) => t.name && t.name !== "TBD";

// List odds (see getListOdds); the match page has the full model.
async function Prediction({ m }) {
  const q = await getListOdds();
  const p = q.odds(m);
  if (p == null) return <span className="small muted">Odds inside</span>;
  return (
    <div>
      <ProbBar p={p} />
      <div className="row center" style={{ marginTop: 6 }}>
        <Grade p={p} />
      </div>
    </div>
  );
}

// The firmest calls on the schedule, strongest first, each with how calls that firm have done.
export async function BestCalls({ matches, n = 6 }) {
  const [q, market] = await Promise.all([getListOdds(), soon(getMarketRecord(), 1500, null)]);
  const best = await q.firmest(matches, n);
  if (!best.length) return null;
  return (
    <section className="stack reveal" data-room="matches">
      <SectionHead
        icon={<Target size={18} />}
        title="Firmest calls"
        sub="Who our odds back most clearly on the schedule, and how often calls that firm were right before. Picks against a lineup too new for its rating to say much are left out. Open a match for the full case."
      >
        <Link href="/matches" className="btn">
          Every match <ArrowRight size={16} />
        </Link>
      </SectionHead>
      <div className="card">
        {best.map(({ m, p }) => {
          const s = p >= 0.5 ? 0 : 1;
          const rated = m.teams.map((t) => q.team(t.name));
          const priced = !!q.prices[m.id]; // then past calls with prices in them count, else those on ratings alone
          const calls = (priced ? market : q)?.calls ?? [];
          const like = callsLike(rated.every((t) => t?.rating) ? calls : [], p, priced || rated.every(isRanked)); // the records are of rated teams
          return (
            <Link key={m.id} href={`/match/${m.id}`} prefetch={false} className="list-row">
              <Logo src={rated[s]?.logo} size={30} />
              <span className="grow" style={{ minWidth: 0 }}>
                <b>{m.teams[s].name}</b> <span className="muted">to beat {m.teams[1 - s].name}</span>
                <span className="row tiny muted" style={{ marginTop: 4, gap: 8 }}>
                  <Grade p={p} />
                  <span className="ellipsis">
                    {m.eta ? `in ${m.eta}` : m.day} · {m.event}
                  </span>
                </span>
              </span>
              <span className="right" style={{ minWidth: 92 }}>
                <b className="display" style={{ fontSize: "1.25rem" }}>
                  {pct(Math.max(p, 1 - p))}
                </b>
                {like.n > 0 && (
                  <span className="tiny muted" style={{ display: "block" }}>
                    {like.won} of {like.n} right
                  </span>
                )}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

// Tournament name → VLR event id, so any match row can link to its tournament.
export const eventIds = (events) => Object.fromEntries(events.map((e) => [e.name, e.id]));

const undecided = (m) => m.teams.length < 2 || !m.teams.some(named);

// One schedule row, read like a fixture: team 1, the odds or the score, team 2. The whole row opens the match (a
// stretched link) and the tournament name is its own link on top, so tournaments are one click away from every schedule.
export function MatchRow({ m, eventId }) {
  const live = isLive(m);
  const done = !live && m.teams.some((t) => t.score != null);
  const won = done && m.teams.some((t) => t.winner); // a best-of-two can end level
  const side = (t) => (
    <span className="mrow-team" data-out={(won && !t.winner) || !named(t) ? "" : undefined}>
      {named(t) && <Flag cc={t.flag} />}
      <b className="ellipsis">{named(t) ? t.name : "To be decided"}</b>
      {t.winner && <small className="win">won</small>}
    </span>
  );
  return (
    <div className="mrow" data-s={live ? "live" : done ? "results" : "upcoming"} data-e={slug(m.event)}>
      <b className="mrow-when">
        {live ? (
          <span className="loss">
            <span className="live-dot" /> Live
          </span>
        ) : done ? (
          "Final"
        ) : m.eta ? (
          `in ${m.eta}`
        ) : (
          m.status
        )}
      </b>
      <Link href={`/match/${m.id}`} prefetch={false} className="mrow-game stretch">
        {undecided(m) ? (
          <span className="small muted">Teams to be decided</span>
        ) : (
          <>
            {side(m.teams[0])}
            <span className="mrow-mid">
              {(live || m.teams.some((t) => t.score != null)) && (
                <b className="display">
                  {m.teams[0].score ?? 0}–{m.teams[1].score ?? 0}
                </b>
              )}
              {!done &&
                !live &&
                (known(m) ? (
                  <Suspense fallback={<span className="skeleton" />}>
                    <Prediction m={m} />
                  </Suspense>
                ) : (
                  <span className="small muted">vs</span>
                ))}
            </span>
            {side(m.teams[1])}
          </>
        )}
      </Link>
      <div className="mrow-event">
        <Logo src={m.icon} size={26} />
        <span>
          {eventId ? (
            <Link href={`/event/${eventId}`} prefetch={false} className="ellipsis above">
              {m.event}
            </Link>
          ) : (
            <span className="ellipsis">{m.event}</span>
          )}
          <small className="ellipsis">{m.series?.replace("–", ": ")}</small>
        </span>
      </div>
    </div>
  );
}

async function MatchCardBody({ m }) {
  const q = await getListOdds();
  const rated = m.teams.map((t) => q.team(t.name));
  const teams = m.teams.map((t, i) => ({ name: t.name, logo: rated[i]?.logo ?? null }));
  const tags = teams.map((t) => t.name);
  const p = q.odds(m);
  const live = isLive(m); // these odds don't know the score; the match page's do
  return (
    <>
      <div className="mcard-teams">
        {teams.slice(0, 2).flatMap((t, i) => [
          i ? (
            <span key="vs" className="vs">
              {live ? m.teams.map((x) => x.score ?? 0).join("–") : "vs"}
            </span>
          ) : null,
          <div key={i} className="team">
            <Orb src={t.logo} size={60} name={t.name} />
            <span className={`ellipsis ${i ? "t2" : "t1"}`} style={{ maxWidth: "100%" }}>
              {tags[i]}
            </span>
          </div>,
        ])}
      </div>
      {live ? <span className="tiny muted">Live odds inside</span> : p != null ? <ProbBar p={p} /> : <span className="tiny muted">Odds inside</span>}
    </>
  );
}

// Rail card for upcoming matches: logos and odds stream in once the match analysis is ready.
export function MatchCard({ m }) {
  return (
    <Link href={`/match/${m.id}`} prefetch={false} className="card mcard glow">
      <div className="row between tiny">
        <span className="row strong" style={{ gap: 6, flexShrink: 0 }}>
          {isLive(m) ? <span className="live-dot" /> : null}
          {isLive(m) ? "Live" : m.eta ? `in ${m.eta}` : m.status}
        </span>
        <span className="dim ellipsis">{m.series}</span>
      </div>
      <Suspense
        fallback={
          <div className="mcard-teams">
            {m.teams.slice(0, 2).flatMap((t, i) => [
              i ? (
                <span key="vs" className="vs">
                  vs
                </span>
              ) : null,
              <div key={i} className="team">
                <span className="logo-orb skeleton" style={{ "--s": "60px" }} />
                <span className="ellipsis" style={{ maxWidth: "100%" }}>
                  {t.name}
                </span>
              </div>,
            ])}
          </div>
        }
      >
        <MatchCardBody m={m} />
      </Suspense>
      <span className="tiny muted ellipsis">{m.event}</span>
    </Link>
  );
}

// VLR links its own card where a story has no picture; that's no picture either.
async function CoverImage({ id }) {
  const src = await getArticleCover(id).catch(() => null);
  return src && !/vlr\.gg\/img\//.test(src) ? <Photo src={src} /> : null;
}

// Kinds of story: on a card, as a filter, and the section whose hue they wear.
export const KINDS = { match: ["Match", "Match reports", "matches"], move: ["Roster", "Roster moves", "players"], other: ["News", "Other news", "news"] };

// The article's share image, on top of a poster of the story's subject for when there's none or it doesn't load.
function Cover({ id, title }) {
  return (
    <div className="cover">
      <Poster title={title} />
      <Suspense fallback={null}>
        <CoverImage id={id} />
      </Suspense>
    </div>
  );
}

// A headline with its scoreline set like one: "2-1" would otherwise break in two at the end of a line.
export const Headline = ({ title }) =>
  title.split(/(?<!\d)(\d-\d)(?!\d)/).map((part, i) =>
    i % 2 ? (
      <b key={i} className="score">
        {part.replace("-", "–")}
      </b>
    ) : (
      part
    ),
  );

// Headline card: all of it opens the article on VLR, except the teams it names (n.teams, when the page knows them).
export function NewsCard({ n, big }) {
  const [label, , room] = KINDS[kindOf(n.title)];
  const Title = big ? "h2" : "h3";
  return (
    <article className="card glow ncard" data-lead={big ? "" : undefined} data-room={room} data-f={n.tokens}>
      <Cover id={n.id} title={n.title} />
      <div className="ncard-body">
        <p className="tiny muted">
          <span className="chip" style={{ "--c": "var(--accent)" }}>
            {label}
          </span>
          <Flag cc={n.flag} /> {n.date ? `${shortDate(n.date)} · ` : ""}
          {n.author}
        </p>
        <Title>
          <a href={n.url} target="_blank" rel="noopener noreferrer" className="stretch">
            <Headline title={n.title} />
          </a>
        </Title>
        {n.teaser && <p className="small muted clamp2">{n.teaser}</p>}
        <div className="ncard-foot tiny">
          {n.teams?.slice(0, 3).map((t) => (
            <Link key={t.id} href={`/team/${t.id}`} prefetch={false} className="above">
              {t.name}
            </Link>
          ))}
          <span className="ink" style={{ "--c": "var(--accent)" }} aria-hidden="true">
            Read on VLR <ArrowUpRight size={14} />
          </span>
        </div>
      </div>
    </article>
  );
}

// Broadcast-style score strip under the header: live matches, then the latest results. The strip is
// doubled so the scroll loops seamlessly; the copy is hidden from screen readers and the tab order.
export async function Ticker() {
  const [upcoming, results] = await Promise.all([safe(getUpcoming(), []), safe(getResults(), [])]);
  const items = [...upcoming.filter(isLive), ...results.slice(0, 14)].filter((m) => m.teams.length === 2);
  if (!items.length) return null;
  const strip = (copy) =>
    items.map(({ id, teams: [a, b], ...m }) => (
      <Link key={id} href={`/match/${id}`} prefetch={false} className="tick" tabIndex={copy ? -1 : undefined}>
        <b className={isLive(m) ? "live" : undefined}>{isLive(m) ? "Live" : "FT"}</b>
        <span className={a.winner || isLive(m) ? "strong" : "muted"}>{a.name}</span>
        <b className="display">
          {a.score ?? 0}–{b.score ?? 0}
        </b>
        <span className={b.winner || isLive(m) ? "strong" : "muted"}>{b.name}</span>
      </Link>
    ));
  return (
    <div className="ticker" role="region" aria-label="Live and latest scores">
      <div className="ticker-track">
        <span>{strip(false)}</span>
        <span aria-hidden="true">{strip(true)}</span>
      </div>
    </div>
  );
}

// Matches grouped by day, VLR-style, with a filter per tournament. A day's undecided matches fold into one line, so a
// bracket nobody has reached yet doesn't bury the matches you can look at.
export function Schedule({ list, events }) {
  if (!list.length) return null;
  const ids = eventIds(events);
  const tournaments = Object.entries(Object.groupBy(list, (m) => m.event))
    .map(([name, matches]) => ({ value: slug(name), label: name, count: matches.length }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
  const slugs = (matches) => [...new Set(matches.map((m) => slug(m.event)))].join(" ");
  const row = (m) => <MatchRow key={m.id} m={m} eventId={ids[m.event]} />;
  return (
    <div className="schedule">
      <Filter attr="e" color="var(--yellow)" options={[{ value: "all", label: "All tournaments" }, ...tournaments]}>
        {Object.entries(Object.groupBy(list, (m) => m.day)).map(([day, matches]) => {
          const [, date, nearby] = day.match(/^(.*\d{4})\s*(\D*)$/) ?? [null, day, ""]; // "Sun, October 11, 2026 Yesterday"
          const open = matches.filter(undecided);
          const fold = open.length > 2;
          return (
            <section key={day} className="day" data-e={slugs(matches)}>
              <h2 className="day-label">
                {nearby || date} {nearby && <small>{date}</small>}
              </h2>
              {matches.filter((m) => !fold || !undecided(m)).map(row)}
              {fold && (
                <details data-e={slugs(open)}>
                  <summary>More matches, teams to be decided</summary>
                  {open.map(row)}
                </details>
              )}
            </section>
          );
        })}
      </Filter>
    </div>
  );
}
