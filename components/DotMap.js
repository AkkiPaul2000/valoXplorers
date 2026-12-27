"use client";
// A plane of dots, each a link to the player or team it stands for: the map of every pro on /players, the regions on
// /rankings and a player's peers on their page. The dot nearest the pointer or finger answers, arrow keys walk from dot
// to dot, and when the numbers behind x and y change the dots travel to their new places.
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "./widgets";
import { median, nameTags, spread, ticks, toward } from "@/lib/dots";
import { Meter, STAT_LABELS } from "./ui";
import { CountUp } from "./widgets";

const REACH = 36; // how near a dot has to be to answer, in pixels
const ARROWS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

// Memoised, so moving the pointer over 340 dots redraws two of them. No prefetching: that would build hundreds of pages.
const Dot = memo(function Dot({ d, n, at, tag, on, stop, shift, under }) {
  return (
    <Link
      href={d.href}
      prefetch={false}
      className="dot"
      data-id={d.id}
      data-on={on ? "" : undefined}
      data-faint={d.faint ? "" : undefined}
      data-me={d.me ? "" : undefined}
      tabIndex={stop ? 0 : -1}
      aria-label={`${d.name}, ${d.note}: ${d.values.map((v) => v.join(" ")).join(", ")}`}
      style={{ "--c": d.color, "--n": n % 24, translate: at }}
    >
      {tag && <b data-side={tag}>{d.name}</b>}
      {on && (
        <span className="chart-tip" data-under={under ? "" : undefined} style={{ "--shift": `${shift}px` }}>
          <strong>{d.name}</strong>
          <small>{d.note}</small>
          {d.values.map(([label, value]) => (
            <span key={label}>
              {label} <b>{value}</b>
            </span>
          ))}
          <em>Open profile</em>
        </span>
      )}
    </Link>
  );
});

// dots: [{ id, href, x, y (0–1, y up), color, name, note, values: [[label, text]], weight, faint, me }], best first.
//   weight: how much a dot deserves its name beside it (see nameTags)
//   faint: stay in the background · me: the one this page is about
// names: how many names to write · open: id of a dot that shows its details unasked
// strip: only x counts, so dots just stack · from: [x, y] all dots start from when the chart opens
export default function DotMap({ dots, label, size = 11, names = 0, open, strip = false, from, className = "", children }) {
  const plane = useRef(null);
  const picking = useRef(false);
  const [box, setBox] = useState(null); // [width, height], once measured
  const [hover, setHover] = useState(null);
  const [focus, setFocus] = useState({}); // { id, here }: the dot Tab last stood on, and whether it still does

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setBox([entry.contentRect.width, entry.contentRect.height]));
    observer.observe(plane.current);
    return () => observer.disconnect();
  }, []);

  const [w, h] = box ?? [1000, 400];
  const wide = w < 600 ? Math.round(size * 0.82) : size;
  const placed = useMemo(
    () =>
      spread(
        dots.map((d) => ({ id: d.id, name: d.name, weight: d.weight, faint: d.faint, x: d.x * w, y: (1 - d.y) * h })),
        wide + 1,
        strip ? h / (wide + 1) / 2 - 0.3 : 0,
      ),
    [dots, w, h, wide, strip],
  );
  // Not before the plane is measured: names laid out for another width would stick out of a phone's screen.
  const tags = useMemo(
    () =>
      box
        ? nameTags(
            placed.filter((p) => !p.faint),
            w,
            w < 600 ? Math.ceil(names / 2) : names,
          )
        : {},
    [box, placed, w, names],
  );
  const entry = placed.find((p) => p.id === focus.id) ?? placed.find((p) => !p.faint) ?? placed[0]; // the one Tab reaches
  const active = hover ?? (focus.here ? focus.id : open);

  const nearest = (e) => {
    const rect = plane.current.getBoundingClientRect();
    const far = (p) => Math.hypot(p.x - e.clientX + rect.left, p.y - e.clientY + rect.top);
    const best = placed.reduce((a, b) => (a && far(a) <= far(b) ? a : b), null);
    return best && far(best) < REACH ? best.id : null;
  };
  const walk = (e) => {
    const next = ARROWS[e.key] && toward(placed, entry, ...ARROWS[e.key]);
    if (!next) return;
    e.preventDefault();
    setHover(null);
    plane.current.querySelector(`[data-id="${next.id}"]`).focus();
  };

  return (
    <div
      ref={plane}
      className={`dotmap ${className}`}
      role="group"
      aria-label={label}
      style={{ "--d": `${wide}px` }}
      onPointerDown={(e) => {
        // A finger picks the nearest dot first; a tap on the picked one, or on its details, opens it.
        picking.current = e.pointerType !== "mouse" && !e.target.closest("[data-on]");
        if (picking.current) setHover(nearest(e));
      }}
      onPointerMove={(e) => (e.pointerType === "mouse" || picking.current) && setHover(nearest(e))}
      onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
      onClickCapture={(e) => picking.current && e.detail > 0 && e.preventDefault()}
      onFocus={(e) => setFocus({ id: e.target.dataset.id, here: true })}
      onBlur={() => setFocus((f) => ({ ...f, here: false }))}
      onKeyDown={walk}
    >
      {children}
      {dots.map((d, i) => {
        const p = placed[i];
        const [x, y] = from ?? [d.x, d.y];
        const on = d.id === active;
        return (
          <Dot
            key={d.id}
            d={d}
            n={i}
            at={box ? `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px` : `${(x * 100).toFixed(2)}cqw ${((1 - y) * 100).toFixed(2)}cqh`}
            tag={tags[d.id]}
            on={on}
            stop={p === entry}
            shift={on ? Math.max(104 - p.x, 0) + Math.min(w - 104 - p.x, 0) : 0}
            under={on && !strip && p.y < 130}
          />
        );
      })}
    </div>
  );
}

const TILES = [
  ["rating", 2, 1],
  ["kd", 2, 1],
  ["kas", 0, 100],
  ["adr", 0, 1],
  ["kpr", 2, 1],
  ["fkpr", 1, 100],
];

// A player among everyone in the same role, one stat at a time: press a stat and the whole role lines up along it.
// me, peers (without me): { id, name, team, rating, kd, kas, adr, kpr, fkpr } · role: "initiators"
export function Peers({ me, peers, role, color }) {
  const [stat, setStat] = useState("rating");
  // The share of peers below a value, a tie counting half: the same reading as the radar's.
  const beats = (key) => {
    const [mine, all] = [me[key], [me, ...peers].map((p) => p[key])];
    return Math.round((100 * (all.filter((v) => v < mine).length + all.filter((v) => v === mine).length / 2)) / all.length);
  };
  const [label, show] = STAT_LABELS[stat];
  const { dots, mid, marks, at, best } = useMemo(() => {
    const everyone = [me, ...peers]; // always in this order: a dot that moves in the document jumps instead of travelling
    const values = everyone.map((p) => p[stat]);
    const pad = (Math.max(...values) - Math.min(...values)) * 0.05;
    const [lo, hi] = [Math.min(...values) - pad, Math.max(...values) + pad];
    const at = (v) => (v - lo) / (hi - lo);
    const [, show] = STAT_LABELS[stat];
    return {
      at,
      mid: median(values),
      marks: ticks(lo, hi, 7),
      best: everyone.reduce((a, b) => (b[stat] > a[stat] ? b : a)),
      dots: everyone.map((p, i) => ({
        id: p.id,
        href: `/player/${p.id}`,
        x: at(p[stat]),
        y: 0.5,
        color,
        name: p.name,
        note: p.team ?? "",
        values: [[STAT_LABELS[stat][0], show(p[stat])]],
        me: i === 0,
      })),
    };
  }, [me, peers, stat, color]);

  return (
    <div className="peers">
      <div className="peers-stats" role="group" aria-label="Compare by">
        {TILES.map(([key, decimals, scale]) => (
          <button key={key} type="button" className="stat-tile" aria-pressed={key === stat} onClick={() => setStat(key)}>
            <span className="tiny muted strong">{STAT_LABELS[key][0]}</span>
            <b>
              <CountUp to={me[key] * scale} decimals={decimals} suffix={scale === 100 ? "%" : ""} />
            </b>
            <Meter value={beats(key)} color={color} />
            <span className="tiny dim">beats {beats(key)}%</span>
          </button>
        ))}
      </div>
      <DotMap
        strip
        dots={dots}
        size={dots.length > 90 ? 13 : 15}
        className="swarm"
        label={`${dots.length} ${role} as dots by ${label}. Arrow keys move from player to player, Enter opens one.`}
      >
        <div className="scale" aria-hidden="true">
          {marks.map((v) => (
            <i key={stat + v} className="tx" style={{ left: `${at(v) * 100}%` }}>
              <span>{show(v)}</span>
            </i>
          ))}
          <i className="mx" style={{ translate: `${at(mid) * 100}cqw 0` }}>
            <span>median {show(mid)}</span>
          </i>
          <i className="who" data-left={at(me[stat]) > 0.8 ? "" : undefined} style={{ "--c": color, translate: `${at(me[stat]) * 100}cqw 0` }}>
            <span>{me.name}</span>
          </i>
        </div>
      </DotMap>
      <p className="small muted" aria-live="polite">
        {label} {show(me[stat])}: better than {beats(stat)}% of {dots.length} {role}.{" "}
        {best.id === me.id ? "Nobody is higher." : `${best.name} leads with ${show(best[stat])}.`}
      </p>
    </div>
  );
}
