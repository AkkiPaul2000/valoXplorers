"use client";
// Every pro, three ways: collectible cards, one dot each on a map of two stats, or a table. Role and search apply to all
// three; on the map a search lights players up among the rest instead of hiding everyone else.
import { useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ChartScatter, LayoutGrid, List, Search } from "lucide-react";
import { correlation, median, ticks } from "@/lib/dots";
import { plain } from "@/lib/search";
import DotMap from "./DotMap";
import { Agent, Face, Logo, PlayerCard, ROLE_META, RoleChip, STAT_LABELS, TierBadge, hasPhoto } from "./ui";
import { Link, Tilt, useAddress } from "./widgets";

const VIEWS = [
  ["cards", "Cards", LayoutGrid],
  ["map", "Map", ChartScatter],
  ["table", "Table", List],
];
const ROLES = ["All", "Duelist", "Initiator", "Controller", "Sentinel"];
const SORTS = [
  ["rolePct", "Role score"],
  ["rating", "Rating"],
  ["kd", "K:D"],
  ["kas", "KAS"],
  ["adr", "ADR"],
  ["kpr", "Kills"],
  ["apr", "Assists"],
  ["fkpr", "First kills"],
];
const STEP = 20; // how many to show at a time below the podium: fills rows of five, four and two
const COLUMNS = ["rating", "kd", "kas", "adr", "kpr", "apr", "fkpr", "dpr"];

// What the map can put on an axis: its name mid-sentence, and what it counts.
const AXES = {
  adr: ["ADR", "average damage per round"],
  kas: ["KAS", "rounds with a kill, an assist or a survival"],
  rating: ["rating", "kills, damage and survival together, where 1.00 is average"],
  rolePct: ["role score", "percentile among players of the same role"],
  kd: ["K:D", "kills per death"],
  kpr: ["kills per round"],
  apr: ["assists per round"],
  fkpr: ["first kills", "rounds they opened with a kill"],
  dpr: ["deaths per round"],
  rounds: ["rounds played", "in the last 90 days"],
};
const ASKS = [
  ["Firepower or consistency?", "adr", "kas"],
  ["Does going first cost lives?", "fkpr", "dpr"],
  ["Kills or assists?", "kpr", "apr"],
  ["Does playing more help?", "rounds", "rating"],
];
const title = (s) => s[0].toUpperCase() + s.slice(1);
const show = (key, v) => (STAT_LABELS[key]?.[1] ?? String)(v);

const START = { view: "cards", role: "All", sort: "rolePct", q: "", x: "adr", y: "kas" };
const ALLOWED = { view: VIEWS.map(([v]) => v), role: ROLES, sort: SORTS.map(([s]) => s), x: Object.keys(AXES), y: Object.keys(AXES) };
const fits = (key, value) => key === "q" || ALLOWED[key].includes(value);

// others: who the search finds besides the players shown here: [[id, name, the team's tag, its name]]
export default function PlayerExplorer({ players, others }) {
  const [{ view, role, sort, q, x, y }, choose] = useAddress(START, fits);
  const [limit, setLimit] = useState(STEP);
  const set = (change) => {
    choose(change);
    setLimit(STEP);
  };

  const inRole = useMemo(
    () => players.filter((p) => role === "All" || p.role === role).sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1)),
    [players, role, sort],
  );
  const words = plain(q);
  const found = useMemo(() => (words ? inRole.filter((p) => [p.name, p.team, p.teamName].some((s) => plain(s).includes(words))) : null), [inRole, words]);
  const list = found ?? inRole;
  const podium = view === "cards" && !found ? list.slice(0, 3) : [];
  const shown = podium.length + limit;
  // The button may be gone once it's pressed: the keyboard goes on from the first of the new players.
  const box = useRef(null);
  const more = () => {
    flushSync(() => setLimit(limit + STEP));
    box.current.querySelectorAll(".pcard, .pros tbody a")[shown]?.focus();
  };

  return (
    <div className="stack" style={{ gap: 14 }} ref={box}>
      <div className="row between wrapflex" style={{ gap: 12 }}>
        <div className="seg" role="group" aria-label="View">
          {VIEWS.map(([value, label, Icon]) => (
            <button key={value} type="button" aria-pressed={view === value} onClick={() => set({ view: value })}>
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
        <div className="row finder">
          <label className="search">
            <Search size={16} />
            <input
              className="input"
              type="search"
              placeholder="Player or team"
              value={q}
              onChange={(e) => set({ q: e.target.value })}
              aria-label="Search players"
            />
          </label>
          {view !== "map" && (
            <select className="select" value={sort} onChange={(e) => set({ sort: e.target.value })} aria-label="Sort by">
              {SORTS.map(([key, label]) => (
                <option key={key} value={key}>
                  Sort: {label}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
      <div className="seg roles" role="group" aria-label="Role">
        {ROLES.map((r) => {
          const meta = ROLE_META[r];
          return (
            <button key={r} type="button" aria-pressed={role === r} style={meta ? { "--seg-c": meta.color } : undefined} onClick={() => set({ role: r })}>
              {meta && <meta.Icon size={14} />}
              {r}
              <small>{r === "All" ? players.length : players.filter((p) => p.role === r).length}</small>
            </button>
          );
        })}
      </div>

      <p className="sr-only" aria-live="polite">
        {found && (found.length === 1 ? "1 player in the table matches" : `${found.length || "No"} players in the table match`)}
      </p>
      {words && <Beyond q={q.trim()} words={words} players={players} others={others} none={!list.length} />}

      {view === "map" && <PlayerMap players={inRole} everyone={players} found={found} x={x} y={y} set={set} />}

      {podium.length > 0 && (
        <div className="podium">
          {podium.map((p, i) => (
            <div key={p.id}>
              <Tilt>
                <PlayerCard p={p} />
              </Tilt>
              <b className="step" data-place={i + 1}>
                {i + 1}
              </b>
            </div>
          ))}
        </div>
      )}

      {view === "cards" && (
        <div className="pcards">
          {list.slice(podium.length, shown).map((p) => (
            <Tilt key={p.id}>
              <PlayerCard p={p} />
            </Tilt>
          ))}
        </div>
      )}

      {view === "table" && list.length > 0 && (
        <div className="card flat">
          <div className="table-wrap">
            <table className="pros">
              <thead>
                <tr>
                  <th className="num">#</th>
                  <th>Player</th>
                  <th>Role</th>
                  <th aria-sort={sort === "rolePct" ? "descending" : undefined}>Score</th>
                  {COLUMNS.map((c) => (
                    <th key={c} className="num" aria-sort={c === sort ? "descending" : undefined}>
                      {STAT_LABELS[c][0]}
                    </th>
                  ))}
                  <th className="num">Rounds</th>
                </tr>
              </thead>
              <tbody>
                {list.slice(0, shown).map((p, i) => (
                  <tr key={p.id}>
                    <td className="num dim">{i + 1}</td>
                    <td>
                      <Link href={`/player/${p.id}`} prefetch={false} className="row" style={{ gap: 10 }}>
                        {hasPhoto(p.id) ? <Face id={p.id} size={30} /> : <Agent name={p.agents[0]?.agent ?? p.name} size={30} />}
                        <span className="strong">{p.name}</span>
                        <span className="tiny dim">{p.team}</span>
                      </Link>
                    </td>
                    <td>
                      <RoleChip role={p.role} />
                    </td>
                    <td>
                      <span className="row" style={{ gap: 8 }}>
                        <b style={{ width: 26 }}>{p.rolePct}</b>
                        <TierBadge score={p.rolePct} />
                      </span>
                    </td>
                    {COLUMNS.map((c) => (
                      <td key={c} className="num" style={c === sort ? { fontWeight: 800 } : undefined}>
                        {STAT_LABELS[c][1](p[c])}
                      </td>
                    ))}
                    <td className="num">{p.rounds}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {view !== "map" && list.length > shown && (
        <button type="button" className="btn" style={{ justifySelf: "center" }} onClick={more}>
          Show more · {list.length - shown} left
        </button>
      )}
    </div>
  );
}

// What else a search finds: the teams of that name, and the players who aren't in the table.
const CHIPS = 14;
function Beyond({ q, words, players, others, none }) {
  const fits = (s) => plain(s).includes(words);
  const teams = [...new Map(players.filter((p) => p.teamId && (fits(p.team) || fits(p.teamName))).map((p) => [p.teamId, p])).values()];
  const named = others.filter(([, name]) => fits(name)).sort((a, b) => a[1].length - b[1].length); // the closest name is the shortest
  const rest = [...named, ...others.filter(([, name, tag, team]) => !fits(name) && (fits(tag) || fits(team)))];
  return (
    <div className="stack small muted" style={{ gap: 10 }}>
      {none && <p>{rest.length ? "Nobody in the table matches that search." : "No player matches that search."}</p>}
      <div className="row wrapflex" style={{ gap: 8 }}>
        {teams.slice(0, 5).map((t) => (
          <Link key={t.teamId} href={`/team/${t.teamId}`} prefetch={false} className="chip">
            <Logo src={t.teamLogo} size={18} /> {t.teamName}
          </Link>
        ))}
        <Link href={`/teams#q=${encodeURIComponent(q)}`} className="inline-link">
          Search all teams
        </Link>
      </div>
      {rest.length > 0 && (
        <div className="row wrapflex" style={{ gap: 8 }}>
          Fewer than 100 rounds in 90 days:
          {rest.slice(0, CHIPS).map(([id, name, team]) => (
            <Link key={id} href={`/player/${id}`} prefetch={false} className="chip">
              {hasPhoto(id) && <Face id={id} size={24} />} {name} <small className="dim">{team}</small>
            </Link>
          ))}
          {rest.length > CHIPS && <span>and {rest.length - CHIPS} more</span>}
        </div>
      )}
    </div>
  );
}

// How the two stats move together, in words.
function reading(r) {
  const size = Math.abs(r);
  if (size < 0.2) return "hardly go together";
  if (r > 0) return size > 0.8 ? "move almost in step" : size > 0.5 ? "tend to rise together" : "rise together a little";
  return size > 0.5 ? "pull in opposite directions" : "pull a little in opposite directions";
}

// Everyone in the role as a dot on two stats. The scale covers all players, so switching role shows where that role
// lives on the same map; the medians are of the players shown.
function PlayerMap({ players, everyone, found, x, y, set }) {
  const map = useMemo(() => {
    const axis = (key, marks) => {
      const all = everyone.map((p) => p[key]);
      const pad = (Math.max(...all) - Math.min(...all)) * 0.05;
      const [lo, hi] = [Math.min(...all) - pad, Math.max(...all) + pad];
      const at = (v) => (v - lo) / (hi - lo);
      const values = players.map((p) => p[key]);
      const mid = median(values);
      return { at, values, mid, ticks: ticks(lo, hi, marks).map((v) => [at(v), show(key, v)]) };
    };
    const [across, up] = [axis(x, 8), axis(y, 7)];
    const lit = new Set(found?.map((p) => p.id));
    const dots = players.map((p) => {
      const [px, py] = [across.at(p[x]), up.at(p[y])];
      return {
        id: p.id,
        href: `/player/${p.id}`,
        x: px,
        y: py,
        color: ROLE_META[p.role]?.color,
        name: p.name,
        note: [p.teamName ?? p.team, p.role].filter(Boolean).join(" · "),
        values: [x, y].map((key) => [title(AXES[key][0]), show(key, p[key])]),
        // Names go to whoever is furthest from the middle, or to the players you searched for.
        weight: lit.size ? Number(lit.has(p.id)) : Math.hypot(px - across.at(across.mid), py - up.at(up.mid)),
        faint: lit.size > 0 && !lit.has(p.id),
      };
    });
    return { across, up, dots, lit, r: correlation(across.values, up.values) };
  }, [players, everyone, found, x, y]);

  const { across, up, dots, lit, r } = map;
  // Picking the stat that's already on the other axis swaps the two.
  const pick = (side) => (e) =>
    set({ x, y, [side]: e.target.value, ...(e.target.value === (side === "x" ? y : x) && { [side === "x" ? "y" : "x"]: side === "x" ? x : y }) });
  const menu = (side, value, label) => (
    <select className="select" value={value} onChange={pick(side)} aria-label={label}>
      {Object.entries(AXES).map(([key, [name]]) => (
        <option key={key} value={key}>
          {title(name)}
        </option>
      ))}
    </select>
  );
  const [nx, ny] = [AXES[x], AXES[y]];
  return (
    <section className="card pmap">
      <div className="asks" role="group" aria-label="Questions for the map">
        {ASKS.map(([ask, ax, ay]) => (
          <button key={ask} type="button" className="chip" aria-pressed={x === ax && y === ay} onClick={() => set({ x: ax, y: ay })}>
            {ask}
          </button>
        ))}
      </div>
      <div className="axis">↑ {menu("y", y, "Stat going up")}</div>
      <DotMap
        dots={dots}
        names={12}
        open={lit.size === 1 ? [...lit][0] : undefined}
        from={[across.at(across.mid), up.at(up.mid)]}
        label={`${dots.length} players as dots: ${nx[0]} across, ${ny[0]} up. Arrow keys move from player to player, Enter opens one. The table view has the same numbers.`}
      >
        <div className="scale" aria-hidden="true">
          {across.ticks.map(([at, text]) => (
            <i key={x + text} className="tx" style={{ left: `${at * 100}%` }}>
              <span>{text}</span>
            </i>
          ))}
          {up.ticks.map(([at, text]) => (
            <i key={y + text} className="ty" style={{ bottom: `${at * 100}%` }}>
              <span>{text}</span>
            </i>
          ))}
          <i className="mx" style={{ translate: `${across.at(across.mid) * 100}cqw 0` }}>
            <span>median {show(x, across.mid)}</span>
          </i>
          <i className="my" style={{ translate: `0 ${(1 - up.at(up.mid)) * 100}cqh` }}>
            <span>median {show(y, up.mid)}</span>
          </i>
        </div>
      </DotMap>
      <div className="row between wrapflex">
        <div className="legend">
          {ROLES.slice(1).map((r) => (
            <span key={r} style={{ "--c": ROLE_META[r].color }}>
              {r}
            </span>
          ))}
        </div>
        <div className="axis end">{menu("x", x, "Stat going across")} →</div>
      </div>
      <p className="small muted" aria-live="polite">
        {lit.size > 0 && (
          <b>
            {lit.size} {lit.size === 1 ? "player" : "players"} lit up.{" "}
          </b>
        )}
        Across these {dots.length} players, {nx[0]} and {ny[0]} {reading(r)} (r = {r.toFixed(2).replace("-", "−")}).
      </p>
      <p className="tiny dim">
        {[nx, ny]
          .filter(([, meaning]) => meaning)
          .map(([name, meaning]) => `${title(name)}: ${meaning}.`)
          .join(" ")}{" "}
        Players with the same numbers sit side by side.
      </p>
    </section>
  );
}
