import { Fragment, Suspense } from "react";
import Image from "next/image";
import { ArrowRight, ArrowRightLeft, ArrowUpRight, Megaphone, Newspaper, Swords, TrendingUp, Trophy, UserRoundMinus } from "lucide-react";
import { getClubs, getFree, getGameAssets, getMoves, getPlayer, getReports, getResults, getUpdated } from "@/lib/data";
import { HEADLINES, getNews, headlineOf, inForm, kindOf, teamFinder, winsOf, withRoles } from "@/lib/news";
import { Outage } from "@/components/live";
import {
  CardHead,
  Empty,
  Face,
  Logo,
  Orb,
  Page,
  PlayerLink,
  ROLE_META,
  RoleChip,
  Said,
  SectionHead,
  Source,
  SubNav,
  TeamLink,
  ours,
  pct,
  shortDate,
} from "@/components/ui";
import { AutoRefresh, Filter, Link } from "@/components/widgets";
import { FEW } from "@/lib/teams";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta({
  title: "Valorant news: transfers, rumours & results",
  description:
    "Who changed Valorant teams, what's rumoured and who is out of a lineup, the latest wins with their map scores, and the teams with the best win rates and longest winning runs.",
  path: "/news",
});

// ---------- VLR's headlines (HEADLINES in lib/news.js) ----------

const KINDS = {
  transfer: { name: "Transfer", many: "Transfers", room: "players", Icon: ArrowRightLeft },
  match: { name: "Match", many: "Matches", room: "matches", Icon: Swords },
  other: { name: "News", many: "Other", room: "news", Icon: Newspaper },
};

// The teams a headline names, up to four on one plate, or the sign of its kind when it names none.
function Sign({ teams, Icon }) {
  const logos = teams.filter((t) => t.logo).slice(0, 4);
  if (logos.length > 1)
    return (
      <span className="logo-orb news-four">
        {logos.map((t) => (
          <img key={t.id} src={t.logo} alt="" loading="lazy" />
        ))}
      </span>
    );
  if (teams.length) return <Orb src={teams[0].logo} name={teams[0].name} />;
  return (
    <span className="news-sign" aria-hidden="true">
      <Icon />
    </span>
  );
}

async function Headlines() {
  const [news, clubs] = await Promise.all([getNews(), getClubs()]);
  if (!news.length) return <Empty>VLR.gg isn&apos;t answering right now, so there are no headlines. They come back by themselves.</Empty>;
  const teamsIn = teamFinder(clubs);
  const list = news.map((n) => ({ ...n, kind: kindOf(n.title), teams: teamsIn(n.title) }));
  const count = (kind) => list.filter((n) => n.kind === kind).length;
  return (
    <Filter options={[{ value: "all", label: "All" }, ...Object.entries(KINDS).map(([kind, { many }]) => ({ value: kind, label: many, count: count(kind) }))]}>
      <div className="news-list">
        {list.map(({ title, url, date, kind, teams }) => {
          const { name, room, Icon } = KINDS[kind];
          return (
            <article key={url} className="card glow news-item" data-f={kind} data-room={room}>
              <Sign teams={teams} Icon={Icon} />
              <div>
                <h3>
                  <a href={url} target="_blank" rel="noopener noreferrer" className="stretch">
                    {title}
                    <span className="sr-only"> (on VLR.gg, in a new tab)</span>
                  </a>
                </h3>
                <p className="small muted">
                  <span className="news-kind">
                    <Icon size={13} /> {name}
                  </span>
                  {date && shortDate(date)}
                  {teams.map((t) => (
                    <Link key={t.id} href={`/team/${t.id}`} prefetch={false} className="above">
                      {t.name}
                    </Link>
                  ))}
                </p>
              </div>
              <span className="news-out small" aria-hidden="true">
                <b>Read on VLR.gg</b> <ArrowUpRight size={17} />
              </span>
            </article>
          );
        })}
      </div>
    </Filter>
  );
}

// ---------- Who changed teams ----------

const SHOWN = 12; // moves before the rest folds away

const dayOf = (t) => new Date(t).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const byDay = (moves) => [...Map.groupBy(moves, (m) => dayOf(m.date))];

// Who announced a move, with a link to each post.
function Told({ players }) {
  const posts = [...new Map(players.map((p) => [p.link, p])).values()];
  if (posts.length < 2) return <>Announced by <Source a={players[0]} /></>;
  return (
    <>
      Announced:{" "}
      {posts.map((p, i) => (
        <Fragment key={p.link}>
          {i > 0 && " · "}
          <Source a={{ link: p.link, by: p.name }} />
        </Fragment>
      ))}
    </>
  );
}

// Who came and from where: a stream of dots for each, in the colour of their role, running into the new team.
const Flow = ({ m }) => (
  <div className="news-flow">
    <Orb src={m.team.logo} name={m.team.name} />
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {m.players.map((p, i) => {
        const y = (100 * (i + 0.5)) / m.players.length;
        return <path key={p.id ?? p.name} d={`M0 50C55 50 45 ${y} 100 ${y}`} style={{ "--c": ROLE_META[p.role].color }} />;
      })}
    </svg>
    <ul>
      {m.players.map((p) => {
        const { color, Icon } = ROLE_META[p.role];
        return (
          <li key={p.id ?? p.name} style={{ "--c": color }}>
            <Face id={p.id} size={120} />
            <div>
              <span className="row">
                <PlayerLink p={p} />
                <Icon size={14} className="ink" aria-label={p.role} />
                {p.sub && (
                  <small className="chip" title="Joins as a substitute">
                    Sub
                  </small>
                )}
                {p.back && (
                  <small className="chip" title="Has played for them before">
                    Back
                  </small>
                )}
              </span>
              {p.from && (
                <TeamLink t={p.from} className="small muted ellipsis">
                  from {p.from.name}
                </TeamLink>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  </div>
);

const Move = ({ m }) => (
  <article className="card news-move">
    <h4 className="display">
      <TeamLink t={m.team} />
    </h4>
    <Flow m={m} />
    {m.first ? (
      <Link href={`/match/${m.first.id}`} prefetch={false} className="news-first" style={{ "--c": m.first.win ? "var(--win)" : "var(--loss)" }}>
        <b className={`display ${m.first.win ? "win" : "loss"}`}>
          {m.first.rf}–{m.first.ra}
        </b>
        <span className="grow ellipsis">
          {m.first.win ? "Won" : "Lost"} against {m.first.opponent}
        </span>
      </Link>
    ) : (
      <p className="news-first">
        <span>
          <Told players={m.players} />
        </span>
      </p>
    )}
  </article>
);

// The older ones, in a line or two each.
const Older = ({ moves }) => (
  <ul className="news-older">
    {moves.map((m) => (
      <li key={m.key}>
        <Logo src={m.team.logo} size={28} />
        <div>
          <TeamLink t={m.team} className="strong" />
          {m.players.map((p) => (
            <span key={p.id ?? p.name}>
              {" · "}
              <PlayerLink p={p} />{" "}
              {p.from && (
                <span className="muted">
                  {p.back ? "back from" : "from"} {p.from.name}
                </span>
              )}
            </span>
          ))}
          <br />
          {m.first ? (
            <Link href={`/match/${m.first.id}`} prefetch={false} className="small muted">
              {m.first.win ? "Won" : "Lost"} {m.first.rf}–{m.first.ra} against {m.first.opponent}
            </Link>
          ) : (
            <span className="small muted">
              <Told players={m.players} />
            </span>
          )}
        </div>
      </li>
    ))}
  </ul>
);

// The biggest move lately, as the story the page opens with.
const Lead = ({ m }) => (
  <section className="card mhero news-lead" data-room="players">
    <div>
      <p className="eyebrow">
        <ArrowRightLeft size={16} /> The biggest move lately
      </p>
      <h2>{headlineOf(m)}</h2>
      {m.first ? (
        <p>
          It started with a {m.first.rf}–{m.first.ra} {m.first.win ? "win" : "loss"} against {m.first.opponent}, in the {m.first.event} on {dayOf(m.first.date)}.
        </p>
      ) : (
        <p>
          <Told players={m.players} /> on {dayOf(m.date)}. They haven&apos;t played together yet.
        </p>
      )}
      <div className="row wrapflex">
        {m.first && (
          <Link href={`/match/${m.first.id}`} prefetch={false} className="btn primary">
            How it went <ArrowRight size={16} />
          </Link>
        )}
        {m.team.id && (
          <Link href={`/team/${m.team.id}`} prefetch={false} className="btn">
            More on {m.team.name}
          </Link>
        )}
      </div>
    </div>
    <Flow m={m} />
  </section>
);

// ---------- Who isn't in a lineup any more ----------

const Free = ({ people }) => (
  <ul className="news-free">
    {people.map((p) => (
      <li key={p.id ?? p.name}>
        <Face id={p.id} size={48} />
        <div>
          <PlayerLink p={p} />
          <small className="muted">
            {p.gone.kind === "bench" ? `${p.gone.note} at ` : "left "}
            <TeamLink t={p.team} />
          </small>
          <small className="muted">
            {shortDate(p.gone.t)} · <Source a={p.gone} />
          </small>
        </div>
      </li>
    ))}
  </ul>
);

// ---------- Who wins ----------

// How it went on for a winner. n: the run it's on today.
const since = (n) => (n > 1 ? `${n} wins in a row` : n > 0 ? "Won its last match" : n < -1 ? `${-n} losses in a row since` : "Has lost since");

const Dots = ({ w, l }) => <i className="news-dots" style={{ "--won": w, "--n": w + l }} />;

export default async function News() {
  const [clubs, moves, rumours, free, results, assets] = await Promise.all([getClubs(), getMoves(), getReports(), getFree(), getResults(), getGameAssets()]);
  const fresh = await withRoles(moves.slice(0, SHOWN), getPlayer);
  const older = moves.slice(SHOWN);
  const [lead] = fresh.toSorted((a, b) => b.players.length - a.players.length); // the newest of the biggest
  const others = fresh.filter((m) => m !== lead);
  const wins = winsOf(results, clubs).slice(0, 8);
  const { rates, runs } = inForm(clubs);

  return (
    <Page>
      <SectionHead
        level={1}
        eyebrow={<AutoRefresh at={await getUpdated()} />}
        title={
          <>
            Valorant news: <span className="hl">moves and wins</span>
          </>
        }
        sub="Who changed teams and what's rumoured, how the latest matches went map by map, and which teams are in form."
      />
      {clubs.length > 0 ? (
        <SubNav
          label="News sections"
          items={[
            ...(HEADLINES ? [["headlines", "Headlines"]] : []),
            ...(others.length ? [["transfers", "Transfers"]] : []),
            ...(rumours.length ? [["rumours", "Rumours"]] : []),
            ...(free.length ? [["free", "Out of a lineup"]] : []),
            ...(wins.length ? [["wins", "Latest wins"]] : []),
            ...(rates.length || runs.length ? [["form", "In form"]] : []),
          ]}
        />
      ) : (
        <Outage />
      )}

      {HEADLINES && (
        <section id="headlines" className="stack">
          <SectionHead
            icon={<Newspaper size={18} />}
            title="Headlines"
            sub={
              <>
                All of them come from{" "}
                <a href="https://www.vlr.gg/news" target="_blank" rel="noopener noreferrer" className="inline-link">
                  VLR.gg
                </a>
                , and that&apos;s where they open.
              </>
            }
          />
          <Suspense
            fallback={
              <div className="ghosts">
                <div className="ghost" style={{ height: 480 }} />
                <div className="ghost" style={{ height: 480 }} />
              </div>
            }
          >
            <Headlines />
          </Suspense>
        </section>
      )}

      {lead && <Lead m={lead} />}

      {others.length > 0 && (
        <section id="transfers" className="stack reveal" data-room="players">
          <SectionHead
            icon={<ArrowRightLeft size={18} />}
            title="Transfers"
            sub="What teams have announced in the last 90 days, and who has turned up in another lineup. A score is from the first match with the new team."
          >
            <div className="row wrapflex news-roles">
              {["Duelist", "Initiator", "Controller", "Sentinel"].map((role) => (
                <RoleChip key={role} role={role} />
              ))}
            </div>
          </SectionHead>
          {byDay(others).map(([day, list]) => (
            <section key={day} className="stack">
              <h3 className="day-label">{day}</h3>
              <div className="news-moves">
                {list.map((m) => (
                  <Move key={m.key} m={m} />
                ))}
              </div>
            </section>
          ))}
          {older.length > 0 && (
            <details className="rest">
              <summary className="btn">Show the other {older.length}</summary>
              <div className="card">
                {byDay(older).map(([day, list]) => (
                  <section key={day}>
                    <h3 className="day-label">{day}</h3>
                    <Older moves={list} />
                  </section>
                ))}
              </div>
            </details>
          )}
        </section>
      )}

      {rumours.length > 0 && (
        <section id="rumours" className="stack reveal" data-room="players">
          <SectionHead
            icon={<Megaphone size={18} />}
            title="Rumours and team news"
            sub="A rumour is what others report and the team hasn't confirmed. The link goes to whoever says so."
          />
          <div className="card">
            <Said list={rumours.slice(0, SHOWN)} />
            {rumours.length > SHOWN && (
              <details className="rest">
                <summary className="btn">Show the other {rumours.length - SHOWN}</summary>
                <Said list={rumours.slice(SHOWN)} />
              </details>
            )}
          </div>
        </section>
      )}

      {free.length > 0 && (
        <section id="free" className="stack reveal" data-room="players">
          <SectionHead
            icon={<UserRoundMinus size={18} />}
            title="Out of a lineup"
            sub="They left a team or lost their place in it in the last 90 days, and no other has announced them yet."
          />
          <div className="card">
            <Free people={free} />
          </div>
        </section>
      )}

      {wins.length > 0 && (
        <section id="wins" className="stack reveal" data-room="matches">
          <SectionHead
            icon={<Swords size={18} />}
            title="Latest wins"
            sub="With the map scores, and the winner's win rate over the last 12 months: a dot for each match, lit when it was won."
          >
            <Link href="/results" className="btn">
              All results <ArrowRight size={16} />
            </Link>
          </SectionHead>
          <div className="news-wins">
            {wins.map(({ id, winner, loser, maps, event, time }) => (
              <article key={id} className="card glow news-win">
                <Orb src={winner.logo} name={winner.name} />
                <div>
                  <h3>
                    <Link href={`/match/${id}`} prefetch={false} className="stretch">
                      {winner.name} <span>beat {loser.name}</span>
                    </Link>
                  </h3>
                  <p className="small muted">
                    {shortDate(time)} · {event}
                  </p>
                </div>
                <b className="display news-score">
                  {winner.score}–{loser.score}
                </b>
                <ol className="news-maps">
                  {maps.map((g, i) => (
                    <li key={i}>
                      {assets.maps[g.map]?.strip && <Image className="art" src={ours(assets.maps[g.map].strip)} alt="" fill sizes="110px" />}
                      <small>{g.map}</small>
                      <b className={g.score[0] > g.score[1] ? "win" : "loss"}>{g.score.join("–")}</b>
                    </li>
                  ))}
                </ol>
                <div className="news-rate">
                  <p className="row between small muted">
                    <span>
                      <b className="display">{pct(winner.share)}</b> win rate
                    </span>
                    {winner.w}–{winner.l}
                  </p>
                  <Dots {...winner} />
                  <p className="small muted">{since(winner.streak)}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {(rates.length > 0 || runs.length > 0) && (
        <section id="form" className="stack reveal" data-room="teams">
          <SectionHead
            icon={<TrendingUp size={18} />}
            title="Who's in form"
            sub={`Teams that have played in the last 120 days. A win rate is the share of matches won over the last 12 months, from ${FEW} matches up.`}
          />
          <div className="grid g2">
            <div className="card">
              <CardHead icon={<Trophy size={18} />} title="Best win rates" />
              {rates.slice(0, 10).map((c, i) => (
                <Link key={c.id} href={`/team/${c.id}`} prefetch={false} className="list-row">
                  <b className="place" data-place={i + 1}>
                    {i + 1}
                  </b>
                  <Orb src={c.logo} size={38} name={c.name} />
                  <span className="grow news-rate">
                    <b className="ellipsis">{c.name}</b>
                    <Dots {...c} />
                  </span>
                  <span className="right news-number">
                    <b className="display">{pct(c.share)}</b>
                    <small className="muted">
                      {c.w}–{c.l}
                    </small>
                  </span>
                </Link>
              ))}
            </div>
            <div className="card">
              <CardHead icon={<TrendingUp size={18} />} title="Longest winning runs" />
              {runs.slice(0, 10).map((c) => (
                <div key={c.id} className="list-row news-streak">
                  <b className="display news-run">{c.streak}</b>
                  <Orb src={c.logo} size={38} name={c.name} />
                  <Link href={`/team/${c.id}`} prefetch={false} className="strong ellipsis">
                    {c.name}
                  </Link>
                  <span className="news-beaten">
                    {c.form.slice(0, c.streak).map((f) => (
                      <Link key={f.id} href={`/match/${f.id}`} prefetch={false} title={`${f.rf}–${f.ra} against ${f.opponent}, ${shortDate(f.date)}`}>
                        <b className="win">
                          {f.rf}–{f.ra}
                        </b>
                        <small className="ellipsis">{f.opponent}</small>
                      </Link>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </Page>
  );
}
