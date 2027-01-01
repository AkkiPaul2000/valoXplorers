// Presentational pieces shared by server pages and client widgets: no data fetching in here.
import Image from "next/image";
import { Landing, Link } from "./widgets";
import { Fragment, ViewTransition } from "react";
import { ArrowUpRight, Cloud, Info, Radar, Shield, Shuffle, Zap } from "lucide-react";
import { gradeOf } from "@/lib/decision";
import { COPY, absolute } from "@/lib/site";
import { ROLES, ROLE_WEIGHTS } from "@/lib/model";
import { month } from "@/lib/teams";

export const pct = (p, digits = 0) => `${(p * 100).toFixed(digits)}%`;
export const signed = (n, digits = 0) => {
  const size = Math.abs(n).toFixed(digits);
  return `${Number(size) ? (n > 0 ? "+" : "−") : "±"}${size}`; // sign after rounding, so never "−0.0"
};
export const shortDate = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
// With the year, once it's so long ago that the day alone could mean two.
export const when = (t) => `${shortDate(t)}${t < Date.now() - 300 * 864e5 ? `, ${new Date(t).getUTCFullYear()}` : ""}`;
export const longDate = (t) => new Date(t).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

export const ROLE_META = {
  Duelist: { color: "var(--red)", Icon: Zap },
  Initiator: { color: "var(--yellow)", Icon: Radar },
  Controller: { color: "var(--violet)", Icon: Cloud },
  Sentinel: { color: "var(--mint)", Icon: Shield },
  Flex: { color: "var(--dim)", Icon: Shuffle },
  Unknown: { color: "var(--dim)", Icon: Shuffle },
};

// Card rarity from the role-score percentile, named after Valorant's ranks.
const TIERS = [
  [97, "Radiant", "#fff1a1"],
  [90, "Immortal", "#ff6b93"],
  [80, "Ascendant", "#2ef0a6"],
  [65, "Diamond", "#c69bff"],
  [50, "Platinum", "#4fd8cf"],
  [35, "Gold", "#ffc94d"],
  [20, "Silver", "#c9cde3"],
  [10, "Bronze", "#d99a63"],
  [0, "Iron", "#8b8fa8"],
];
export const tierOf = (score = 0) => {
  const [, name, color] = TIERS.find(([min]) => score >= min);
  return { name, color };
};

const share = (v) => (v == null ? "–" : pct(v));
export const STAT_LABELS = {
  rating: ["Rating", (v) => v?.toFixed(2)],
  kd: ["K:D", (v) => v?.toFixed(2)],
  kas: ["KAS", share],
  adr: ["ADR", (v) => v?.toFixed(0)],
  kpr: ["Kills/rd", (v) => v?.toFixed(2)],
  apr: ["Assists/rd", (v) => v?.toFixed(2)],
  fkpr: ["First kills", share],
  dpr: ["Deaths/rd", (v) => v?.toFixed(2)],
};

// The numbers to compare two players of a role by.
export const roleStats = (role) => (ROLES.includes(role) ? Object.keys(ROLE_WEIGHTS[role]) : ["rating", "kd", "kas", "adr", "kpr"]);

// valorant-api.com ids for agent art. Their face icons are ~400 KB PNGs, so they go through the image
// optimizer. An agent newer than this list shows its first letters.
const AGENT_IDS = {
  astra: "41fb69c1-4189-7b37-f117-bcaf1e96f1bf",
  breach: "5f8d3a7f-467b-97f3-062c-13acf203c006",
  brimstone: "9f0d8ba9-4140-b941-57d3-a7ad57c6b417",
  chamber: "22697a3d-45bf-8dd7-4fec-84a9e28c69d7",
  clove: "1dbf2edd-4729-0984-3115-daa5eed44993",
  cypher: "117ed9e3-49f3-6512-3ccf-0cada7e3823b",
  deadlock: "cc8b64c8-4b25-4ff9-6e7f-37b4da43d235",
  fade: "dade69b4-4f5a-8528-247b-219e5a1facd6",
  gekko: "e370fa57-4757-3604-3648-499e1f642d3f",
  harbor: "95b78ed7-4637-86d9-7e41-71ba8c293152",
  hush: "ddd5a15c-4fbe-42fa-3789-11a55ca5ee04",
  iso: "0e38b510-41a8-5780-5e8f-568b2a4f2d6c",
  jett: "add6443a-41bd-e414-f6ad-e58d267f4e95",
  kayo: "601dbbe7-43ce-be57-2a40-4abd24953621",
  killjoy: "1e58de9c-4950-5125-93e9-a0aee9f98746",
  miks: "7c8a4701-4de6-9355-b254-e09bc2a34b72",
  neon: "bb2a4828-46eb-8cd1-e765-15848195d751",
  omen: "8e253930-4c05-31dd-1b6c-968525494517",
  phoenix: "eb93336a-449b-9c1b-0a54-a891f7921d69",
  raze: "f94c3b30-42be-e959-889c-5aa313dba261",
  reyna: "a3bfb853-43b2-7238-a4f1-ad90e9e46bcc",
  sage: "569fdd95-4d10-43ab-ca70-79becc718b46",
  skye: "6f2a04ca-43e0-be17-7f36-b3908627744d",
  sova: "320b2a48-4d9b-a075-30f1-1f93a9b638fa",
  tejo: "b444168c-4e35-8076-db47-ef9bf368f384",
  veto: "92eeef5d-43b5-1d4a-8d03-b3927a09034b",
  viper: "707eab51-4836-f488-046a-cda6bf494859",
  vyse: "efba5359-4016-a1e5-7626-b1ae76895940",
  waylay: "df1cb487-4902-002e-5c17-d28e83e78588",
  yoru: "7f94d92c-4234-0a36-9646-3a87eb8b5c89",
};
export const ours = (url) => (COPY ? url : url?.replace("https://media.valorant-api.com/", "/art/")); // see next.config.mjs
export const agentIcon = (agent) => AGENT_IDS[agent] && ours(`https://media.valorant-api.com/agents/${AGENT_IDS[agent]}/displayicon.png`);

// GRID's player id → [file, where the face is in it ("50% 20%"), how much closer to go], from next.config.mjs.
const PHOTOS = JSON.parse(process.env.PLAYER_PHOTOS);
export const hasPhoto = (id) => id in PHOTOS;
export const photoOf = (id) => `${COPY ?? ""}/photos/${PHOTOS[id][0]}`;

// A player's photo, if public/photos has one, else an avatar: nobody's face, a head with a headset in the colours around it.
// The avatar is also under the photo, for when that doesn't load. The photo itself stays whole: this only shows a part of it.
export function Face({ id, className = "", size = 256, eager }) {
  const [, at, zoom] = PHOTOS[id] ?? [];
  const width = Math.round(at ? size * 1.5 * zoom : size); // those are 3:2, so a square shows two thirds of their width
  return (
    <span className={`face ${className}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <path className="shirt" d="M4 100C5 80 20 73 37 69h26c17 4 32 11 33 31Z" />
        <path className="collar" d="M36 69 50 83 64 69" />
        <path className="skin" d="M40 56h20v13c0 3-6 9-10 9s-10-6-10-9Z" />
        <path className="shade" d="M40 60c5 5 15 5 20 0v5c-5 5-15 5-20 0Z" />
        <path className="skin" d="M30 36c0-15 8-23 20-23s20 8 20 23c0 14-9 28-20 28S30 50 30 36Z" />
        <path className="hair" d="M29 39c-3-18 7-29 21-29s24 11 21 29c-2-7-4-11-8-14-8 3-18 3-26 0-4 3-6 7-8 14Z" />
        <path className="band" d="M26 38C24 17 35 6 50 6s26 11 24 32" />
        <rect className="cup" x="20.5" y="33" width="11" height="19" rx="5.5" />
        <rect className="cup" x="68.5" y="33" width="11" height="19" rx="5.5" />
        <path className="boom" d="M26 51c1 7 6 10 13 10.5" />
        <rect className="cup" x="38" y="58.5" width="9" height="6" rx="3" />
        <path className="light" d="M26 38.5v8M74 38.5v8" />
      </svg>
      {hasPhoto(id) && (
        <Image
          src={photoOf(id)}
          alt=""
          width={width}
          height={width}
          loading={eager ? "eager" : "lazy"}
          style={at && { objectPosition: at, transformOrigin: at, scale: zoom }}
        />
      )}
    </span>
  );
}

export function Tip({ children }) {
  return (
    <i className="tip" role="img" tabIndex={0} data-tip={children} aria-label={children}>
      <Info size={15} />
    </i>
  );
}

export function Logo({ src, size = 28, alt = "" }) {
  return src ? <img className="logo" src={src} width={size} height={size} alt={alt} loading="lazy" /> : <span style={{ width: size, height: size }} />;
}

// name: shown as initials when there's no logo, or when it doesn't load.
export function Orb({ src, size, alt = "", name = "" }) {
  return (
    <span className="logo-orb" style={size ? { "--s": `${size}px` } : undefined}>
      {src ? <img src={src} alt={alt} loading="lazy" data-name={name.slice(0, 2)} /> : <b aria-hidden="true">{name.slice(0, 2)}</b>}
    </span>
  );
}

export function Agent({ name, size = 24, title }) {
  return agentIcon(name) ? (
    <Image className="agent" src={agentIcon(name)} width={size} height={size} alt={name} title={title ?? name} />
  ) : (
    <span className="agent tiny" style={{ width: size }} title={title ?? name}>
      {name.slice(0, 2)}
    </span>
  );
}

export function RoleChip({ role }) {
  const { color, Icon } = ROLE_META[role] ?? ROLE_META.Unknown;
  return (
    <span className="chip" style={{ "--c": color }}>
      <Icon size={13} /> {role}
    </span>
  );
}

export function TierBadge({ score }) {
  const tier = tierOf(score);
  return (
    <span className="tier" style={{ "--tier": tier.color }}>
      {tier.name}
    </span>
  );
}

export function CardHead({ icon, color, title, info, children }) {
  return (
    <div className="card-head">
      {icon && (
        <span className="icon-badge" style={{ "--c": color }} aria-hidden="true">
          {icon}
        </span>
      )}
      <h3>{title}</h3>
      {children}
      {info && <Tip>{info}</Tip>}
    </div>
  );
}

// level 1 for the head that titles a whole page: one h1 per page. icon: a tile in the accent colour beside the title.
export function SectionHead({ icon, eyebrow, title, sub, level = 2, children }) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div className="section-head">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <Heading style={{ marginTop: eyebrow ? 6 : 0 }}>
          {icon && (
            <span className="icon-badge" aria-hidden="true">
              {icon}
            </span>
          )}
          {title}
        </Heading>
        {sub && <p className={level === 1 ? "muted" : "muted small"}>{sub}</p>}
      </div>
      {children}
    </div>
  );
}

// Win probability for team 1 (p) and team 2, for places that name both teams beside it.
// Keep it short: in a list React moves blocks over 500 bytes to the end of the page, which leaves gaps until its script runs.
export function ProbBar({ p }) {
  return (
    <div
      className="prob"
      data-fav={pct(p) === "50%" ? undefined : p > 0.5 ? 1 : 2}
      role="img"
      aria-label={`${pct(p)} to ${pct(1 - p)}`}
      title="Win chance; the match page has the full read"
    >
      <div className="prob-labels">
        <span className="t1">{pct(p)}</span>
        <span className="t2">{pct(1 - p)}</span>
      </div>
      <div className="prob-track">
        <span style={{ width: pct(p, 1), background: "var(--t1)" }} />
        <span style={{ width: pct(1 - p, 1), background: "var(--t2)" }} />
      </div>
    </div>
  );
}

export function Meter({ value, color = "var(--violet)" }) {
  return (
    <div className="meter">
      <span style={{ width: `${Math.max(2, Math.min(100, value))}%`, background: color }} />
    </div>
  );
}

// How a series or a map went, in a word and its class: a best of two can end level.
export const resultOf = ({ rf, ra }) => (rf > ra ? ["Won", "win"] : rf < ra ? ["Lost", "loss"] : ["Drew", "draw"]);

// A team's line in <EloChart>.
export const eloLine = ({ tag, history }, color) => ({
  name: tag,
  color,
  points: history.map((h) => ({ t: h.date, v: h.rating + h.delta, note: `${h.win ? "Won" : "Lost"} vs ${h.opponent} (${signed(h.delta)})` })),
});

// Recent series (or maps, which name their match) as dots with W, L or D, newest first.
export function Form({ series, n = 10 }) {
  return (
    <div className="form">
      {series.slice(0, n).map((s) => {
        const [word, tone] = resultOf(s);
        const id = s.matchId ?? s.id;
        return (
          <Link key={id} href={`/match/${id}`} prefetch={false} title={`${word} ${s.rf}–${s.ra} vs ${s.opponent} · ${shortDate(s.date)}`}>
            <span className={tone}>{word[0]}</span>
          </Link>
        );
      })}
    </div>
  );
}

// Upcoming | Results switcher shared by the two schedule pages.
export function MatchTabs({ current }) {
  return (
    <nav className="seg" aria-label="Schedule">
      <Link href="/matches" aria-current={current === "upcoming" ? "page" : undefined}>
        Upcoming & live
      </Link>
      <Link href="/results" aria-current={current === "results" ? "page" : undefined}>
        Results
      </Link>
    </nav>
  );
}

const GRADE_COLORS = { strong: "var(--win)", lean: "var(--yellow)" };

// How clear a favourite is, from the win chance (see gradeOf in lib/decision).
export function Grade({ p }) {
  const { key, label } = gradeOf(p);
  return (
    <span className="verdict" style={{ "--c": GRADE_COLORS[key] ?? "var(--dim)" }}>
      {label}
    </span>
  );
}

// Jumps to the sections of a long page. items: [[id, label]]
export function SubNav({ label, items }) {
  return (
    <nav className="subnav" aria-label={label}>
      {/* Lights up the section you're reading, and on a phone keeps that link inside the bar. Inline because Next's
          CSS compiler warns about the selector. */}
      <style href="subnav" precedence="low">
        {`.subnav a:target-current{color:var(--on);background:var(--accent);position:sticky;inset-inline:0;z-index:1;box-shadow:0 0 0 5px var(--solid)}`}
      </style>
      {items.map(([id, name]) => (
        <a key={id} href={`#${id}`}>
          {name}
        </a>
      ))}
    </nav>
  );
}

// Structured data for search engines. "<" is escaped so a team's name can't close the script tag.
export function JsonLd({ data }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

// Breadcrumb trail, shown and as BreadcrumbList data. items: [[name, path]], the last one this page.
export function Crumbs({ items }) {
  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb">
        {items.map(([name, path], i) =>
          i < items.length - 1 ? (
            <Fragment key={path}>
              <Link href={path} prefetch={false}>
                {name}
              </Link>
              <span aria-hidden="true">/</span>
            </Fragment>
          ) : (
            <span key={path} aria-current="page">
              {name}
            </span>
          ),
        )}
      </nav>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: absolute(path) })),
        }}
      />
    </>
  );
}

export function Empty({ children }) {
  return <p className="muted small">{children}</p>;
}

// What teams have announced and others report, a sentence each: the list that team() and player() in lib/stats.js give as news.
// at: the team whose page it's on, which needs no name there.
const SAID = {
  in: ["In", "var(--win)"],
  sub: ["In", "var(--win)"],
  stay: ["Stays", "var(--t1)"],
  out: ["Out", "var(--loss)"],
  bench: ["Out", "var(--loss)"],
  news: ["News", "var(--violet)"],
  report: ["Rumour", "var(--yellow)"],
};
export const PlayerLink = ({ p }) =>
  p.id ? (
    <Link href={`/player/${p.id}`} prefetch={false} className="strong">
      {p.name}
    </Link>
  ) : (
    <b>{p.name}</b>
  );
export const TeamLink = ({ t, children = t.name, className }) =>
  t.id ? (
    <Link href={`/team/${t.id}`} prefetch={false} className={className}>
      {children}
    </Link>
  ) : (
    <span className={className}>{children}</span>
  );
// Where it says so, in a new tab.
export const Source = ({ a }) => (
  <a href={a.link} target="_blank" rel="noopener noreferrer" className="inline-link source">
    {a.by}
    <ArrowUpRight size={13} aria-label="(in a new tab)" />
  </a>
);

function Sentence({ a: { kind, players, text, note, team }, at }) {
  const [s, is] = players.length > 1 ? ["", "are"] : ["s", "is"];
  const from = (p) =>
    p?.from && p.from.id !== at ? (
      <>
        {" "}
        from <TeamLink t={p.from} />
      </>
    ) : null;
  const together = new Set(players.map((p) => p.from?.name)).size < 2; // they come from one team, so it's named once
  const names = players.map((p, i) => (
    <Fragment key={p.id ?? p.name}>
      {i > 0 && (i < players.length - 1 ? ", " : " and ")}
      <PlayerLink p={p} />
      {!together && from(p)}
    </Fragment>
  ));
  const named = team.id !== at && <TeamLink t={team} className="strong" />;
  const first = named && <>{named}: </>;
  if (text)
    return (
      <>
        {first}
        {text.split(/\[[^\]]+\]/).map((piece, i) => (
          <Fragment key={i}>
            {i > 0 && <PlayerLink p={players[i - 1]} />}
            {piece}
          </Fragment>
        ))}
      </>
    );
  if (note)
    return (
      <>
        {first}
        {names} {is} {note}
      </>
    );
  if (kind === "out" || kind === "stay")
    return (
      <>
        {names} {kind === "out" ? "leave" : "stay"}
        {s} {kind === "stay" && named && "with "}
        {named}
      </>
    );
  return (
    <>
      {names} join{s} {named}
      {kind === "sub" && ` as ${s ? "a substitute" : "substitutes"}`}
      {together && from(players[0])}
    </>
  );
}

export const Said = ({ list, at }) => (
  <ul className="said">
    {list.map((a, i) => {
      const [label, color] = a.away && !a.text ? SAID.out : SAID[a.kind];
      return (
        <li key={i} style={{ "--c": color }}>
          <span className="chip">{label}</span>
          <p>
            <Sentence a={a} at={at} />
          </p>
          <small className="muted">
            {when(a.t)} · <Source a={a} />
          </small>
        </li>
      );
    })}
  </ul>
);

// FUT-style card: role score up top; in front the player, a photo or an avatar, behind them their main agent's art in that agent's
// colours. Without enough rounds there's no score to show.
// p: { id, name, team, teamName, teamLogo, role, rolePct, rating, kd, kas, adr, kpr, fkpr, agents, art, then: set when the numbers aren't today's }
// Someone without an id has no page. eager: for an above-the-fold card (a profile hero), so its art isn't lazy-loaded.
export function PlayerCard({ p, eager }) {
  const score = p.rolePct ?? null;
  const tier = tierOf(score ?? 0);
  const { color, Icon } = ROLE_META[p.role] ?? ROLE_META.Unknown;
  const [c1, c2] = p.art?.colors ?? [];
  const stats = [
    ["RTG", p.rating?.toFixed(2)],
    ["K:D", p.kd?.toFixed(2)],
    ["KAS", p.kas != null ? Math.round(p.kas * 100) : null],
    ["ADR", p.adr?.toFixed(0)],
    ["KPR", p.kpr?.toFixed(2)],
    ["FK%", p.fkpr != null ? Math.round(p.fkpr * 100) : null],
  ];
  const Card = p.id ? Link : "div";
  return (
    <Card
      {...(p.id && { href: `/player/${p.id}`, prefetch: false })}
      className="pcard"
      style={{ "--c1": c1, "--c2": c2, "--role": color, "--tier": tier.color, "--n": p.name.length }}
      title={p.then && `Numbers from the 90 days up to ${longDate(p.then)}, their last match`}
    >
      {p.art?.portrait && (
        <Image
          className="pcard-agent"
          src={ours(p.art.portrait)}
          alt=""
          fill
          sizes="(max-width: 720px) 60vw, 300px"
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : "auto"}
        />
      )}
      <div className="pcard-top">
        <div className="pcard-score">
          <b>{score ?? "—"}</b>
          <span className="ink" style={{ "--c": color }}>
            <Icon size={12} /> <i>{p.role}</i>
          </span>
        </div>
        <Logo src={p.teamLogo} size={34} />
      </div>
      <ViewTransition name={p.id ? `player-${p.id}` : undefined} share="morph" default="none">
        <Face className="pcard-face" id={p.id} eager={eager} />
      </ViewTransition>
      <div className="pcard-info">
        {score != null && <TierBadge score={score} />}
        <div className="pcard-name">
          {p.name}
          <small>
            <span>{p.teamName ?? p.team}</span>
            {p.then && <time>· {month(p.then)}</time>}
          </small>
        </div>
        <div className="pcard-stats">
          {stats.map(([label, value]) => (
            <div key={label}>
              {label}
              <b>{value ?? "—"}</b>
            </div>
          ))}
        </div>
      </div>
      <span className="pcard-shine" />
    </Card>
  );
}

// One side of a match hero: logo and name, rank and recent form. score: maps won, next to the logo on the
// inner side; lost dims it.
export function TeamSide({ team, side, series, score, lost }) {
  const Side = team.id ? Link : "div"; // a slot still to be decided has no page
  const link = team.id && { href: `/team/${team.id}`, prefetch: false };
  return (
    <div className="side">
      <Side {...link} className="side">
        <span className="side-top">
          <Orb src={team.logo} alt={`${team.name} logo`} name={team.name} />
          {score != null && <b className={lost ? "side-score dim" : `side-score t${side} big`}>{score}</b>}
        </span>
        <h2 className={`t${side} big`}>{team.name}</h2>
      </Side>
      {team.rating !== undefined && (
        <span className="small muted">
          {[team.rank && `#${team.rank} ${team.region}`, team.rating ? `${team.rating}\u00a0Elo` : "Unrated"].filter(Boolean).join("\u00a0· ")}
        </span>
      )}
      {series?.length > 0 && <Form series={series} n={5} />}
    </div>
  );
}

export const STATUS = {
  ongoing: { label: "Ongoing", color: "var(--mint)" },
  upcoming: { label: "Upcoming", color: "var(--yellow)" },
  completed: { label: "Completed", color: "var(--dim)" },
};

// With who won it, or who's likely to play in it while GRID has no teams for it yet.
export function EventCard({ e, big }) {
  const { label, color } = STATUS[e.status] ?? { label: e.status };
  const likely = e.field?.teams ?? [];
  return (
    <Link href={`/event/${e.id}`} prefetch={false} className={`card ecard glow${big ? " big" : ""}`} data-s={e.status} style={{ "--c": color }}>
      <Orb src={e.logo} size={big ? undefined : 58} name={e.name} />
      <div>
        <span className="row">
          <span className="chip">
            {e.status === "ongoing" && <span className="live-dot" />}
            {label}
          </span>
          {e.won?.length > 0 && (
            <span className="ecard-won small ellipsis">
              {e.won.map((t) => t.logo && <Logo key={t.id} src={t.logo} size={20} />)} <b>{e.won.map((t) => t.name).join(", ")}</b> won
            </span>
          )}
        </span>
        <h3>{e.name}</h3>
        <span className="row small muted">
          {e.prizeValue > 0 && <b>{e.prize}</b>}
          <span>{e.dates}</span>
        </span>
        {likely.length > 0 && (
          <span className="crests tiny muted" role="img" aria-label={`Likely teams: ${likely.map((t) => t.name).join(", ")}`}>
            Likely
            {likely.map((t) => (t.logo ? <Logo key={t.name} src={t.logo} size={22} /> : <b key={t.name}>{t.name}</b>))}
          </span>
        )}
      </div>
    </Link>
  );
}

export function MapArt({ src, alt = "" }) {
  return src ? <Image className="art" src={ours(src)} alt={alt} fill sizes="(max-width: 720px) 100vw, 420px" /> : null;
}

// Wraps a page so route changes cross-fade and rise in (see ::view-transition rules in styles/base.css).
export function Page({ children }) {
  return (
    <ViewTransition enter="page" exit="page" default="none">
      <div className="page">
        {children}
        <Landing />
      </div>
    </ViewTransition>
  );
}
