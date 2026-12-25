"use client";
// Every pro, three ways: collectible cards, one dot each on a map of two stats, or a table. Role and search apply to all
// three; on the map a search lights players up among the rest instead of hiding everyone else.
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Link } from "./widgets";
import { ChartScatter, LayoutGrid, List, Search } from "lucide-react";
import { correlation, median, ticks } from "@/lib/dots";
import DotMap from "./DotMap";
import { Agent, PlayerCard, ROLE_META, RoleChip, STAT_LABELS, TierBadge } from "./ui";
import { Tilt } from "./widgets";

const VIEWS = [
  ["cards", "Cards", LayoutGrid],
  ["map", "Map", ChartScatter],
  ["table", "Table", List],
];
const ROLES = ["All", "Duelist", "Initiator", "Controller", "Sentinel"];
const SORTS = [
  ["rolePct", "Role score"],
  ["rating", "Rating"],
  ["acs", "ACS"],
  ["kd", "K:D"],
  ["kast", "KAST"],
  ["adr", "ADR"],
  ["fkpr", "First kills"],
  ["clp", "Clutches"],
  ["hs", "Headshots"],
];
const STEP = 20; // how many to show at a time below the podium: fills rows of five, four and two
const COLUMNS = ["rating", "acs", "kd", "kast", "adr", "kpr", "apr", "fkpr", "fdpr", "clp", "hs"];

// What the map can put on an axis: its name mid-sentence, and what it counts. Clutches stay off it: players VLR has no
// clutch numbers for arrive here with 0%.
const AXES = {
  acs: ["ACS", "the game's combat score per round, from damage and kills"],
  kast: ["KAST", "rounds with a kill, an assist, a survival or a traded death"],
  rating: ["rating", "VLR's all-round score, where 1.00 is average"],
  rolePct: ["role score", "percentile among players of the same role"],
  kd: ["K:D", "kills per death"],
  adr: ["ADR", "average damage per round"],
  kpr: ["kills per round"],
  apr: ["assists per round"],
  fkpr: ["first kills", "rounds they opened with a kill"],
  fdpr: ["first deaths", "rounds in which they died first"],
  hs: ["headshots", "share of shots that hit the head"],
  rounds: ["rounds played", "in the last 90 days"],
};
const ASKS = [
  ["Firepower or consistency?", "acs", "kast"],
  ["Who takes the first fight?", "fkpr", "fdpr"],
  ["Kills or assists?", "kpr", "apr"],
  ["Do headshots win duels?", "hs", "kd"],
  ["Does playing more help?", "rounds", "rating"],
];
const title = (s) => s[0].toUpperCase() + s.slice(1);
const show = (key, v) => (STAT_LABELS[key]?.[1] ?? String)(v);

const START = { view: "cards", role: "All", sort: "rolePct", q: "", x: "acs", y: "kast" };
const ALLOWED = { view: VIEWS.map(([v]) => v), role: ROLES, sort: SORTS.map(([s]) => s), x: Object.keys(AXES), y: Object.keys(AXES) };

// The choices live in the address after "#", so Back from a player returns to the same map and a view can be shared.
function useAddress() {
  const [state, setState] = useState(START);
  useLayoutEffect(() => {
    const saved = [...new URLSearchParams(location.hash.slice(1))].filter(([key, value]) => key === "q" || ALLOWED[key]?.includes(value));
    setState((s) => ({ ...s, ...Object.fromEntries(saved) }));
  }, []);
  useEffect(() => {
    const hash = new URLSearchParams(Object.entries(state).filter(([key, value]) => value !== START[key])).toString();
    if (hash === location.hash.slice(1)) return undefined;
    const id = setTimeout(() => history.replaceState(null, "", hash ? `#${hash}` : location.pathname), 250);
    return () => clearTimeout(id);
  }, [state]);
  return [state, (change) => setState((s) => ({ ...s, ...change }))];
}

export default function PlayerExplorer({ players }) {
  const [{ view, role, sort, q, x, y }, choose] = useAddress();
  const [limit, setLimit] = useState(STEP);
  const set = (change) => {
    choose(change);
    setLimit(STEP);
  };

  const inRole = useMemo(
    () => players.filter((p) => role === "All" || p.role === role).sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1)),
    [players, role, sort],
  );
  const found = useMemo(() => {
    const words = q.trim().toLowerCase();
    return words ? inRole.filter((p) => [p.name, p.team, p.teamName].some((s) => s?.toLowerCase().includes(words))) : null;
  }, [inRole, q]);
  const list = found ?? inRole;
  const podium = view === "cards" && !found ? list.slice(0, 3) : [];
  const shown = podium.length + limit;

  return (
    <div className="stack" style={{ gap: 14 }}>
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

      {!list.length && <p className="muted">No players match that search.</p>}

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
                        {p.photo ? (
                          <img src={p.photo} alt="" width={30} height={30} style={{ borderRadius: 10, objectFit: "cover" }} />
                        ) : (
                          <Agent name={p.agents[0]?.agent ?? "jett"} size={30} />
                        )}
                        <span className="strong">{p.name}</span>
                        <span className="tiny dim">{p.team}</span>
                      </Link>
                    </td>
                    <td>
                      <RoleChip role={p.role} />
                    </td>
                    <td>
                      <span className="row" style={{ gap: 8 }}>
                        <b style={{ width: 26 }}>{p.rolePct ?? "—"}</b>
                        {p.rolePct != null && <TierBadge score={p.rolePct} />}
                      </span>
                    </td>
                    {COLUMNS.map((c) => (
                      <td key={c} className="num" style={c === sort ? { fontWeight: 800 } : undefined}>
                        {p[c] == null ? "—" : STAT_LABELS[c][1](p[c])}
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
        <button type="button" className="btn" style={{ justifySelf: "center" }} onClick={() => setLimit(limit + STEP)}>
          Show more · {list.length - shown} left
        </button>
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
    const has = (p) => p[x] != null && p[y] != null;
    const axis = (key, marks) => {
      const all = everyone.filter(has).map((p) => p[key]);
      const pad = (Math.max(...all) - Math.min(...all)) * 0.05;
      const [lo, hi] = [Math.min(...all) - pad, Math.max(...all) + pad];
      const at = (v) => (v - lo) / (hi - lo);
      const values = players.filter(has).map((p) => p[key]);
      const mid = median(values);
      return { at, values, mid, ticks: ticks(lo, hi, marks).map((v) => [at(v), show(key, v)]) };
    };
    const [across, up] = [axis(x, 8), axis(y, 7)];
    const lit = new Set(found?.filter(has).map((p) => p.id));
    const dots = players.filter(has).map((p) => {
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
    return { across, up, dots, lit, r: correlation(across.values, up.values), missing: players.length - dots.length };
  }, [players, everyone, found, x, y]);

  const { across, up, dots, lit, r, missing } = map;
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
        {found?.length > 0 && (
          <b>
            {lit.size
              ? `${lit.size} ${lit.size === 1 ? "player" : "players"} lit up${lit.size < found.length ? `, VLR has no numbers for the other ${found.length - lit.size}` : ""}. `
              : `VLR has no numbers on this pair for ${found.length === 1 ? found[0].name : `the ${found.length} players found`}. `}
          </b>
        )}
        Across these {dots.length} players, {nx[0]} and {ny[0]} {reading(r)} (r = {r.toFixed(2).replace("-", "−")}).
        {missing > 0 && ` ${missing} more have no numbers for this pair on VLR.`}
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
