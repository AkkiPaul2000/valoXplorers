// Presentational pieces shared by server pages and client widgets: no data fetching in here.
import Image from "next/image";
import { Link } from "./widgets";
import { Fragment, ViewTransition } from "react";
import { Cloud, Info, Radar, Shield, ShieldAlert, Shuffle, Zap } from "lucide-react";
import { verdict } from "@/lib/betting";
import { dateRange } from "@/lib/season";
import { gradeOf } from "@/lib/decision";
import { absolute } from "@/lib/site";
import { ROLE_WEIGHTS } from "@/lib/model";

export const pct = (p, digits = 0) => `${(p * 100).toFixed(digits)}%`;
export const signed = (n, digits = 0) => {
  const size = Math.abs(n).toFixed(digits);
  return `${Number(size) ? (n > 0 ? "+" : "−") : "±"}${size}`; // sign after rounding, so never "−0.0"
};
export const shortDate = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const longDate = (t) => new Date(t).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

// "us" → 🇺🇸 via regional indicator letters; VLR's "un"/"eu" pseudo-countries work too.
export const flagEmoji = (cc) => (/^[a-z]{2}$/.test(cc ?? "") ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0))) : "🌐");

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

const share = (v) => (v == null ? "–" : pct(v)); // some players have no clutch numbers on VLR
export const STAT_LABELS = {
  rating: ["Rating", (v) => v?.toFixed(2)],
  acs: ["ACS", (v) => v?.toFixed(0)],
  kd: ["K:D", (v) => v?.toFixed(2)],
  kast: ["KAST", share],
  adr: ["ADR", (v) => v?.toFixed(0)],
  kpr: ["KPR", (v) => v?.toFixed(2)],
  apr: ["APR", (v) => v?.toFixed(2)],
  fkpr: ["FK/rd", share],
  fdpr: ["FD/rd", share],
  fkfd: ["FK:FD", (v) => v?.toFixed(2)],
  clp: ["Clutch", share],
  hs: ["HS%", share],
};

export const roleStats = (role) => Object.keys(ROLE_WEIGHTS[role] ?? { rating: 1, acs: 1, kast: 1, adr: 1, kpr: 1 });

// valorant-api.com ids for agent art. Their face icons are ~400 KB PNGs, so they go through the image
// optimizer; an agent newer than this list falls back to VLR's small icon.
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
export const agentIcon = (agent) =>
  AGENT_IDS[agent] ? `https://media.valorant-api.com/agents/${AGENT_IDS[agent]}/displayicon.png` : `https://www.vlr.gg/img/vlr/game/agents/${agent}.png`;

// A player's photo when VLR has one, else their main agent's face.
export function Face({ photo, agent = "jett", alt = "", className, size = 256, eager }) {
  const loading = eager ? "eager" : "lazy";
  if (photo) return <img className={className} src={photo} alt={alt} loading={loading} />;
  return AGENT_IDS[agent] ? (
    <Image className={className} src={agentIcon(agent)} alt={alt} width={size} height={size} loading={loading} />
  ) : (
    <img className={className} src={agentIcon(agent)} alt={alt} loading={loading} />
  );
}

export function Tip({ children }) {
  return (
    <i className="tip" tabIndex={0} data-tip={children} aria-label={children}>
      <Info size={15} />
    </i>
  );
}

export function Flag({ cc }) {
  return (
    <span className="flag" title={cc?.toUpperCase()} aria-hidden="true">
      {flagEmoji(cc)}
    </span>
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
  return AGENT_IDS[name] ? (
    <Image className="agent" src={agentIcon(name)} width={size} height={size} alt={name} title={title ?? name} />
  ) : (
    <img className="agent" src={agentIcon(name)} width={size} height={size} alt={name} title={title ?? name} loading="lazy" />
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
      title="Ratings and prices; more on the match page"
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

// A team's line in <EloChart>. Its Elo after a match is the one VLR prints before the next match and, after the last, the
// current one. Adding a match's change to the Elo before it can miss that by a point: VLR rounds the two separately.
export const eloLine = ({ tag, rating, history }, color) => ({
  name: tag,
  color,
  points: history.map((h, i) => ({
    t: h.date,
    v: history[i + 1]?.rating ?? rating ?? h.rating + h.delta,
    note: `${h.win ? "Won" : "Lost"} vs ${h.opponent} (${signed(h.delta)})`,
  })),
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

export function Outage() {
  return (
    <section className="card stack" style={{ justifyItems: "center", textAlign: "center", padding: "44px 22px", gap: 10 }}>
      <h2>VLR.gg isn&apos;t answering right now</h2>
      <p className="muted" style={{ maxWidth: 560 }}>
        This page needs data that hasn&apos;t been cached yet. VLR sometimes slows down or turns away traffic for a while; the page fills in by itself once
        it&apos;s back.
      </p>
    </section>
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

const VERDICT_COLORS = { Value: "var(--win)", Thin: "var(--yellow)" };

// A price's verdict from its expected return (see verdict in lib/betting).
export function Verdict({ ev }) {
  const label = verdict(ev);
  return (
    <span className="verdict" style={{ "--c": VERDICT_COLORS[label] ?? "var(--dim)" }}>
      {label}
    </span>
  );
}

const GRADE_COLORS = { strong: "var(--win)", lean: "var(--yellow)" };

// How firm a call is, from the win probability (see gradeOf in lib/decision).
export function Grade({ p }) {
  const { key, label } = gradeOf(p);
  return (
    <span className="verdict" style={{ "--c": GRADE_COLORS[key] ?? "var(--dim)" }}>
      {label}
    </span>
  );
}

// Shown wherever prices are: who betting is for, and where to get help.
export function Responsible() {
  return (
    <p className="rg">
      <ShieldAlert size={16} />
      <span>
        18+ only. Betting is restricted or illegal in some places: check your local law and that a bookmaker is licensed where you live. Stake only what you can
        afford to lose; no model makes a bet a sure thing. Need help?{" "}
        <a href="https://www.begambleaware.org" target="_blank" rel="noopener noreferrer">
          BeGambleAware
        </a>{" "}
        ·{" "}
        <a href="https://www.gamblingtherapy.org" target="_blank" rel="noopener noreferrer">
          Gambling Therapy
        </a>
      </span>
    </p>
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

// Structured data for search engines. "<" is escaped so scraped text can't close the script tag.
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

// FUT-style card: role score up top; in front the player's photo, or their main agent's face when VLR
// has no photo; behind it the agent's full art in that agent's colours. Without a rating there's no score to show.
// p: { id, name, team, teamName, teamLogo, photo, role, rolePct, rating, acs, kd, kast, adr, fkpr, agents, art }
// eager: for an above-the-fold card (a profile hero), so its art isn't lazy-loaded.
export function PlayerCard({ p, eager }) {
  const score = p.rating == null ? null : p.rolePct;
  const tier = tierOf(score ?? 0);
  const { color, Icon } = ROLE_META[p.role] ?? ROLE_META.Unknown;
  const [c1, c2] = p.art?.colors ?? [];
  const main = p.agents?.[0]?.agent;
  const stats = [
    ["RTG", p.rating?.toFixed(2)],
    ["ACS", p.acs?.toFixed(0)],
    ["K:D", p.kd?.toFixed(2)],
    ["KAST", p.kast != null ? Math.round(p.kast * 100) : null],
    ["ADR", p.adr?.toFixed(0)],
    ["FK%", p.fkpr != null ? Math.round(p.fkpr * 100) : null],
  ];
  return (
    <Link
      href={`/player/${p.id}`}
      prefetch={false} // a page of cards would fetch every player's page from VLR
      className={`pcard${p.photo ? " has-photo" : ""}`}
      style={{ "--c1": c1, "--c2": c2, "--role": color, "--tier": tier.color, "--n": p.name.length }}
    >
      <Icon className="pcard-emblem" />
      {p.art?.portrait && (
        <Image
          className="pcard-agent"
          src={p.art.portrait}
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
      <ViewTransition name={`player-${p.id}`} share="morph" default="none">
        {p.photo || main ? (
          <Face className={p.photo ? "pcard-photo" : "pcard-photo face"} photo={p.photo} agent={main} eager={eager} />
        ) : (
          <b className="pcard-photo initial" aria-hidden="true">
            {p.name[0]}
          </b>
        )}
      </ViewTransition>
      <div className="pcard-info">
        {score != null && <TierBadge score={score} />}
        <div className="pcard-name">
          {p.name}
          <small>{p.teamName ?? p.team}</small>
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
    </Link>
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
          {team.rating ? `${team.rank ? `#${team.rank} ${team.region}` : "Unranked"}\u00a0· ${team.rating}\u00a0Elo` : "Unrated"}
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

export function EventCard({ e, big }) {
  const { label, color } = STATUS[e.status] ?? { label: e.status };
  return (
    <Link href={`/event/${e.id}`} prefetch={false} className={`card ecard glow${big ? " big" : ""}`} data-s={e.status} style={{ "--c": color }}>
      <Orb src={e.logo} size={big ? undefined : 58} name={e.name} />
      <div>
        <span className="row">
          <span className="chip">
            {e.status === "ongoing" && <span className="live-dot" />}
            {label}
          </span>
          <Flag cc={e.flag} />
        </span>
        <h3>{e.name}</h3>
        <span className="row small muted">
          {e.prizeValue > 0 && <b>{e.prize}</b>}
          <span>{dateRange(e.dates)}</span>
        </span>
      </div>
    </Link>
  );
}

export function MapArt({ src, alt = "" }) {
  return src ? <Image className="art" src={src} alt={alt} fill sizes="(max-width: 720px) 100vw, 420px" /> : null;
}

// Wraps a page so route changes cross-fade and rise in (see ::view-transition rules in styles/base.css).
export function Page({ children }) {
  return (
    <ViewTransition enter="page" exit="page" default="none">
      <div className="page">{children}</div>
    </ViewTransition>
  );
}
