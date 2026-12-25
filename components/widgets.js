"use client";
// Small interactive pieces. Each renders something sensible on the server and enhances after hydration.
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { flushSync } from "react-dom";
import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Ellipsis, Moon, Sun } from "lucide-react";
import { formatOdds } from "@/lib/betting";
import { ticks } from "@/lib/dots";
import { poster } from "@/lib/news";
import { THEME_BAR, THEME_KEY } from "@/lib/site";
import { STAT_LABELS, longDate, shortDate } from "./ui";

export const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Navigation ----------

// next/link that prefetches a page when the visitor reaches for its link (hover, focus, touch) rather than as soon as
// the link is in view, and never with prefetch={false}. For a prefetch our server builds the whole page and asks VLR for
// its data, lists show dozens of links at once, and Next prefetches all of them again after each refresh.
export function Link({ prefetch, onMouseEnter, onMouseLeave, onFocus, onBlur, onTouchStart, ...props }) {
  const [active, setActive] = useState(false);
  const set = (value, handler) => (event) => {
    setActive(value);
    handler?.(event);
  };
  return (
    <NextLink
      {...props}
      prefetch={active && prefetch !== false ? null : false}
      onMouseEnter={set(true, onMouseEnter)}
      onMouseLeave={set(false, onMouseLeave)}
      onFocus={set(true, onFocus)}
      onBlur={set(false, onBlur)}
      onTouchStart={set(true, onTouchStart)}
    />
  );
}

// Detail pages light up the section they belong to.
const PARENT = { "/match/": "/matches", "/results": "/matches", "/event/": "/events", "/player/": "/players", "/team/": "/rankings" };

export function useSection() {
  const path = usePathname();
  return Object.entries(PARENT).find(([prefix]) => path.startsWith(prefix))?.[1] ?? path;
}

// Every section in the header; on phones the ones marked tab become a tab bar and the rest sit behind "More".
export function NavLinks({ items }) {
  const section = useSection();
  const sheet = useRef(null);
  const link = ({ href, label, icon, tab }) => (
    <Link
      key={href}
      href={href}
      title={label}
      aria-label={label}
      aria-current={href === section ? "page" : undefined}
      data-tab={tab ? "" : undefined}
      onClick={() => sheet.current?.hidePopover?.()}
    >
      {icon}
      <span>{label}</span>
    </Link>
  );
  const rest = items.filter((i) => !i.tab);
  return (
    <>
      {items.map(link)}
      <button type="button" className="more" popoverTarget="more-sections" data-on={rest.some((i) => i.href === section) ? "" : undefined}>
        <Ellipsis size={18} />
        <span>More</span>
      </button>
      <div id="more-sections" className="more-sheet" popover="auto" ref={sheet}>
        {rest.map(link)}
      </div>
    </>
  );
}

// ---------- Theme ----------

const savedTheme = () => {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
};
const showTheme = (theme) => {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = THEME_BAR[theme];
};

// The layout's inline script sets the theme before the first paint; React clears it again when it remounts
// <html> in development, so this puts it back.
export function ThemeSwitch() {
  useLayoutEffect(() => showTheme(savedTheme() ?? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")), []);
  const flip = () => {
    const root = document.documentElement;
    const next = root.dataset.theme === "light" ? "dark" : "light";
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {}
    if (!document.startViewTransition || reducedMotion()) return showTheme(next);
    root.classList.add("theming");
    const transition = document.startViewTransition(() => showTheme(next));
    transition.ready.catch(() => {}); // skipped, say by a second click: the theme still changes
    transition.finished.finally(() => root.classList.remove("theming"));
  };
  return (
    <button type="button" className="theme" onClick={flip} aria-label="Switch between light and dark theme" title="Light / dark">
      <i>
        <Sun className="sun" size={16} />
        <Moon className="moon" size={15} />
      </i>
    </button>
  );
}

// ---------- Odds format ----------

// The reader's odds format, kept in this browser and shared by every price on the page.
const ODDS_KEY = "valoxplorers-odds-format";
const subscribeOdds = (notify) => {
  window.addEventListener("odds-format", notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener("odds-format", notify);
    window.removeEventListener("storage", notify);
  };
};
const readOdds = () => {
  try {
    return localStorage.getItem(ODDS_KEY) ?? "decimal";
  } catch {
    return "decimal";
  }
};
export const useOddsFormat = () => useSyncExternalStore(subscribeOdds, readOdds, () => "decimal");

export function Odds({ value }) {
  return formatOdds(value, useOddsFormat());
}

export function OddsFormat() {
  const format = useOddsFormat();
  const choose = (value) => {
    try {
      localStorage.setItem(ODDS_KEY, value);
    } catch {}
    window.dispatchEvent(new Event("odds-format"));
  };
  return (
    <div className="odds-format">
      <span className="small muted">Show odds as</span>
      <div className="seg" role="group" aria-label="Odds format" style={{ "--seg-c": "var(--yellow)" }}>
        {[
          ["decimal", "1.81"],
          ["american", "−123"],
          ["fractional", "13/16"],
          ["implied", "55%"],
        ].map(([value, sample]) => (
          <button key={value} type="button" aria-pressed={format === value} onClick={() => choose(value)}>
            <span>{value}</span> <small>{sample}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- Time ----------

const formatTime = (ts, timeZone, short) =>
  new Date(ts).toLocaleString(
    "en-US",
    short
      ? { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone }
      : { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone, timeZoneName: "short" },
  );

// The server only knows UTC; after hydration this shows the viewer's own timezone. Browsers also punctuate dates
// their own way, so the first text may differ from the server's.
export function LocalTime({ ts, short }) {
  const [text, setText] = useState(() => formatTime(ts, "UTC", short));
  useEffect(() => setText(formatTime(ts, undefined, short)), [ts, short]);
  return (
    <time dateTime={new Date(ts).toISOString()} suppressHydrationWarning>
      {text}
    </time>
  );
}

const UNITS = [
  [86400000, "days"],
  [3600000, "hrs"],
  [60000, "min"],
  [1000, "sec"],
];

export function Countdown({ ts }) {
  const [now, setNow] = useState(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (now != null && ts <= now) {
    return (
      <span className="chip" style={{ "--c": "var(--red)" }}>
        <span className="live-dot" /> Starting now
      </span>
    );
  }
  let rest = Math.max(0, ts - (now ?? ts));
  const parts = UNITS.map(([ms, label]) => {
    const value = Math.floor(rest / ms);
    rest -= value * ms;
    return [value, label];
  });
  return (
    <div className="countdown" role="timer">
      {parts.map(([value, label]) => (
        <span key={label}>
          {now == null ? "--" : String(value).padStart(2, "0")}
          <small>{label}</small>
        </span>
      ))}
    </div>
  );
}

// ---------- Live data ----------

// Re-reads the page from our own server once the copy on screen (rendered at `at`) is `every` seconds old,
// while the tab is visible and online. A HEAD request goes first: it has the server rebuild a page that's past
// its cache window, STALE means that copy isn't ready yet, and when it fails the reader keeps the page they
// have (a refresh that fails makes Next load the whole page again, which in an outage is an error page).
export function AutoRefresh({ at, every }) {
  const router = useRouter();
  const [age, setAge] = useState(null);
  const [busy, start] = useTransition();
  const next = useRef(0);
  const got = useRef({});
  useEffect(() => {
    let gone = false;
    const born = Math.min(at, Date.now()); // the reader's clock can be behind ours
    const tick = async () => {
      if (document.hidden) return;
      const now = Date.now();
      setAge(now - born);
      if (busy || !navigator.onLine || now < next.current || now - born < every * 1000) return;
      next.current = now + 10000;
      const res = await fetch(location.href, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(9000) }).catch(() => null);
      if (gone || !res?.ok || /STALE/.test(res.headers.get("x-nextjs-cache") ?? res.headers.get("x-vercel-cache"))) return;
      // Refresh twice for each copy the server has, told apart by ETag: Chrome may answer the first time from its own
      // cache and fetch the new copy behind it. After the second that copy is on screen, so wait for the next one.
      const tag = res.headers.get("etag");
      const n = got.current.tag === tag ? got.current.n + 1 : 1;
      if (tag && n > 2) return;
      got.current = { tag, n };
      start(() => router.refresh());
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => {
      gone = true;
      clearInterval(id);
    };
  }, [at, every, busy, router]);
  const [ms, unit] = UNITS.find(([size]) => age >= size) ?? UNITS.at(-1);
  // Hidden until the browser knows the age, but there from the start so nothing moves when it appears.
  return (
    <span className="tiny dim" style={{ visibility: age == null ? "hidden" : undefined }}>
      Updated {Math.floor(age / ms)}
      {unit[0]} ago
    </span>
  );
}

// How far team a's chance `p` moved since this browser last showed match `id`, and whether that changed the
// pick. The last 200 matches seen are kept as [id, p] pairs, newest last.
const SEEN_KEY = "valoxplorers-seen";

export function Moved({ id, p, a, b }) {
  const [from, setFrom] = useState(null);
  useEffect(() => {
    try {
      const seen = new Map(JSON.parse(localStorage.getItem(SEEN_KEY)));
      const last = seen.get(id) ?? p;
      setFrom((first) => first ?? last); // fixed for this visit, however often the page refreshes
      seen.delete(id);
      localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, [id, p]].slice(-200)));
    } catch {}
  }, [id, p]);
  if (from == null) return null;
  const pts = Math.abs(p - from) * 100;
  const flipped = p >= 0.5 !== from >= 0.5;
  if (pts < 0.5 && !flipped) return null;
  return (
    <span className="chip" style={{ "--c": p > from ? "var(--t1)" : "var(--t2)" }}>
      {flipped ? "Pick switched to" : `▲ ${pts.toFixed(1)} pts to`} {p > from ? a : b} since you last looked
    </span>
  );
}

// ---------- Motion ----------

// Counts up from zero the first time the number scrolls into view.
export function CountUp({ to, decimals = 0, prefix = "", suffix = "", duration = 1200 }) {
  const [value, setValue] = useState(to);
  const ref = useRef(null);
  useEffect(() => {
    if (reducedMotion() || !ref.current) {
      setValue(to); // a refresh can bring a new number
      return undefined;
    }
    let frame;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const step = (now) => {
        const k = Math.min(1, Math.max(0, now - start) / duration); // the first frame can carry a time before the start
        setValue(to * (1 - (1 - k) ** 3));
        if (k < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    });
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [to, duration]);
  return (
    <span ref={ref}>
      {prefix}
      {value.toLocaleString("en", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {suffix}
    </span>
  );
}

// Throws a handful of dots from wherever you pressed, for picks and other small wins.
export function burst(e, ...colors) {
  if (reducedMotion()) return;
  const box = e.currentTarget.getBoundingClientRect();
  const x = e.clientX || box.left + box.width / 2; // a key press has no position
  const y = e.clientY || box.top + box.height / 2;
  for (let i = 0; i < 26; i += 1) {
    const dot = document.createElement("i");
    dot.className = "spark";
    dot.style.cssText = `left:${x}px;top:${y}px;background:${colors[i % colors.length]}`;
    document.body.append(dot);
    const angle = Math.random() * 2 * Math.PI;
    const far = 40 + Math.random() * 110;
    const at = (reach, drop, scale) => ({
      transform: `translate(${Math.cos(angle) * far * reach}px, ${Math.sin(angle) * far * reach + drop}px) scale(${scale})`,
    });
    dot.animate([at(0, 0, 1), { ...at(1, -40, 0.5 + Math.random()), easing: "ease-in" }, at(1.25, 150, 0)], {
      duration: 800 + Math.random() * 500,
      easing: "cubic-bezier(0.1, 0.8, 0.3, 1)",
    }).onfinish = () => dot.remove();
  }
}

// 3D tilt + holo shine for the card inside (it reads --rx/--ry/--mx/--my). Mouse only.
export function Tilt({ children, max = 10 }) {
  const ref = useRef(null);
  const set = (vars) => {
    const card = ref.current?.firstElementChild;
    if (card) for (const [key, value] of Object.entries(vars)) card.style.setProperty(key, value);
  };
  const move = (e) => {
    if (e.pointerType !== "mouse" || reducedMotion()) return;
    const rect = ref.current.firstElementChild.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    set({ "--ry": `${(x - 0.5) * 2 * max}deg`, "--rx": `${(0.5 - y) * 2 * max}deg`, "--mx": `${x * 100}%`, "--my": `${y * 100}%` });
  };
  return (
    <div ref={ref} onPointerMove={move} onPointerLeave={() => set({ "--rx": "0deg", "--ry": "0deg" })} style={{ display: "contents" }}>
      {children}
    </div>
  );
}

// ---------- Pictures ----------

// A picture over something that can stand on its own: it only shows once it's all there, and steps aside when it can't
// load. Both can happen before React listens, hence the look at the image itself.
export function Photo({ src }) {
  const [state, setState] = useState("");
  const look = (img) => {
    if (img && !img.complete) setState("loading");
    else if (img && !img.naturalWidth) setState("failed");
  };
  return state === "failed" ? null : (
    <img ref={look} src={src} alt="" loading="lazy" data-loading={state ? "" : undefined} onLoad={() => setState("")} onError={() => setState("failed")} />
  );
}

// What a title is about, set as wide as the box it's in (.cover): the art when there's no picture.
export function Poster({ title }) {
  return (
    <svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMax" aria-hidden="true">
      {poster(title).map((l) => (
        <text key={l.y} x="9" y={l.y} textLength={l.width} lengthAdjust="spacingAndGlyphs" style={{ fontSize: `${l.size}px`, fontStretch: `${l.stretch}%` }}>
          {l.word}
        </text>
      ))}
    </svg>
  );
}

// ---------- Filtering ----------

// Pill buttons that hide children whose data-<attr> tokens don't include the chosen value.
// Values must be CSS-safe slugs; "all" shows everything.
export function Filter({ attr = "f", options, children, color }) {
  const [value, setValue] = useState("all");
  const id = `f${useId().replace(/[^a-z0-9]/gi, "")}`;
  // A link on the page to something this filter hides shows everything again, in time for the jump.
  useEffect(() => {
    const show = (e) => {
      const hash = e.target.closest?.('a[href^="#"]')?.hash.slice(1);
      const target = hash && document.getElementById(hash);
      if (target?.closest(`#${id}`) && !target.checkVisibility()) flushSync(() => setValue("all"));
    };
    document.addEventListener("click", show);
    return () => document.removeEventListener("click", show);
  }, [id]);
  return (
    <div id={id} className="stack">
      <div className="seg" role="group" style={{ "--seg-c": color }}>
        {options.map((o) => (
          <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => setValue(o.value)}>
            {o.label}
            {o.count != null && <small>{o.count}</small>}
          </button>
        ))}
      </div>
      {value !== "all" && <style>{`#${id} [data-${attr}]:not([data-${attr}~="${value}"]){display:none}`}</style>}
      {children}
    </div>
  );
}

// ---------- Charts ----------
// Shapes are drawn in an SVG that stretches with the page. Everything with text in it is HTML on top, so labels keep
// their size on a phone.

const AXIS = 30; // room under the plot for dates
const APART = 20; // between the names where two lines end
const dated = (t) => `${shortDate(t)} ’${String(new Date(t).getUTCFullYear()).slice(2)}`;

// Ratings over time. They only change when a match is played, so the lines are steps, one per match. Slide along them
// with a mouse, a finger or the arrow keys to read any date. series: [{ name, color, points: [{ t, v, note }] }], oldest first
export function EloChart({ series, height = 230 }) {
  const [at, setAt] = useState(null); // which of the dates is being read
  const plot = useRef(null);
  useEffect(() => {
    const leave = (e) => plot.current?.contains(e.target) || setAt(null);
    document.addEventListener("pointerdown", leave);
    return () => document.removeEventListener("pointerdown", leave);
  }, []);
  const all = series.flatMap((s) => s.points);
  if (all.length < 2) return null;

  const dates = [...new Set(all.map((p) => p.t))].sort((a, b) => a - b);
  const [t0, t1] = [dates[0], dates.at(-1)];
  const values = all.map((p) => p.v);
  const room = (Math.max(...values) - Math.min(...values)) * 0.09 || 20;
  const [v0, v1] = [Math.min(...values) - room, Math.max(...values) + room];
  const high = height - AXIS;
  const x = (t) => +(((t - t0) / (t1 - t0 || 1)) * 100).toFixed(2);
  const y = (v) => +((1 - (v - v0) / (v1 - v0)) * 100).toFixed(2);
  const read = (s, t) => s.points.findLast((p) => p.t <= t);
  const line = (s) => `${s.points.map((p, i) => (i ? `H${x(p.t)}V${y(p.v)}` : `M${x(p.t)} ${y(p.v)}`)).join("")}H100`;
  const years = Array.from({ length: new Date(t1).getUTCFullYear() - new Date(t0).getUTCFullYear() }, (_, i) =>
    Date.UTC(new Date(t0).getUTCFullYear() + i + 1, 0),
  );

  // Names stand where the lines end, pushed apart when those are close; a line on its own gets its number.
  const ends = series.map((s) => ({ s, v: s.points.at(-1).v, from: (y(s.points.at(-1).v) / 100) * high })).sort((a, b) => a.from - b.from);
  ends.forEach((e, i) => (e.to = i ? Math.max(e.from, ends[i - 1].to + APART) : e.from));
  const slack = ends.length > 1 ? (ends.at(-1).to - ends.at(-1).from) / 2 : 0;
  const shift = Math.min(Math.max(slack, ends.at(-1).to - high + APART / 2), ends[0].to - APART / 2 + slack);

  const scrub = (e) => {
    const box = plot.current.getBoundingClientRect();
    const t = t0 + ((e.clientX - box.left) / box.width) * (t1 - t0);
    setAt(dates.reduce((best, d, i) => (Math.abs(d - t) < Math.abs(dates[best] - t) ? i : best), 0));
  };
  const now = dates[at];
  return (
    <div
      className="elo"
      role="group"
      aria-label={`Elo over time. ${series.map((s) => `${s.name}: ${s.points[0].v} on ${longDate(s.points[0].t)}, ${s.points.at(-1).v} on ${longDate(s.points.at(-1).t)}`).join(". ")}`}
    >
      <div className="elo-read">
        {at == null ? (
          <p className="small muted">
            Each step is one rated match. Slide along the {series.length > 1 ? "lines to compare them on any date" : "line to read any date"}.
          </p>
        ) : (
          series.map((s) => {
            const p = read(s, now);
            return (
              <p key={s.name} style={{ "--c": s.color }}>
                <b className="ink">{s.name}</b>
                <b className="display">{p?.v ?? "–"}</b>
                <span className="muted ellipsis">{p ? `${shortDate(p.t)} · ${p.note}` : "Not rated yet"}</span>
              </p>
            );
          })
        )}
      </div>
      <div
        ref={plot}
        className="elo-plot"
        data-solo={series.length > 1 ? undefined : ""}
        style={{ height: high }}
        onPointerDown={scrub}
        onPointerMove={scrub}
        onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}
      >
        {ticks(v0, v1, 4).map((v) => (
          <i key={v} className="elo-tick" style={{ top: `${y(v)}%` }}>
            {v}
          </i>
        ))}
        {years.map(
          (t) =>
            Math.abs(x(t) - 50) < 28 && (
              <i key={t} className="elo-year" style={{ left: `${x(t)}%` }}>
                {new Date(t).getUTCFullYear()}
              </i>
            ),
        )}
        <i className="elo-date">{dated(t0)}</i>
        <i className="elo-date">{dated(t1)}</i>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {series.map((s) => (
            <g key={s.name} style={{ "--c": s.color }}>
              {series.length === 1 && <path className="area" d={`${line(s)}V100H${x(s.points[0].t)}Z`} />}
              <path className="halo" d={line(s)} />
              <path d={line(s)} />
            </g>
          ))}
        </svg>
        <svg className="elo-lead" viewBox={`0 0 16 ${high}`} aria-hidden="true">
          {ends.map((e) => (
            <path key={e.s.name} d={`M0 ${e.from}L13 ${e.to - shift}`} style={{ "--c": e.s.color }} />
          ))}
        </svg>
        {ends.map((e) => (
          <span key={e.s.name} className="elo-end" style={{ top: e.to - shift, "--c": e.s.color }}>
            {series.length > 1 ? <b className="ink">{e.s.name}</b> : e.v}
          </span>
        ))}
        {ends.map((e) => (
          <i key={e.s.name} className="elo-dot" style={{ left: "100%", top: e.from, "--c": e.s.color }} />
        ))}
        {at != null && (
          <>
            <i className="elo-cross" style={{ left: `${x(now)}%` }} />
            <i className="elo-date on" style={{ left: `clamp(32px, ${x(now)}%, 100% - 32px)` }}>
              {dated(now)}
            </i>
            {series.map((s) => {
              const p = read(s, now);
              return p && <i key={s.name} className="elo-dot on" style={{ left: `${x(now)}%`, top: `${y(p.v)}%`, "--c": s.color }} />;
            })}
          </>
        )}
        <input
          type="range"
          aria-label="Date"
          max={dates.length - 1}
          value={at ?? dates.length - 1}
          aria-valuetext={`${longDate(now ?? t1)}: ${series.map((s) => `${s.name} ${read(s, now ?? t1)?.v ?? "not rated yet"}`).join(", ")}`}
          onChange={(e) => setAt(+e.target.value)}
          onFocus={() => setAt((i) => i ?? dates.length - 1)}
          onBlur={() => setAt(null)}
        />
      </div>
    </div>
  );
}

// Percentiles within a role, one spoke per skill from 0 in the middle to 100. Point at, tap or tab to a spoke for the
// numbers behind it. axes: [{ key, label }]; series: [{ name, role, color, values, raw }], null where VLR has no number;
// options: players to compare with
export function RadarChart({ axes, series, options = [], size = 320 }) {
  const [pick, setPick] = useState("");
  const [on, setOn] = useState(null); // the spoke being read
  const other = options.find((o) => o.id === pick);
  const all = other ? [...series, { ...other, color: "var(--t2)" }] : series;
  const spokes = axes.map((_, i) => [Math.sin((i * 2 * Math.PI) / axes.length), -Math.cos((i * 2 * Math.PI) / axes.length)]);
  const at = (i, v) => spokes[i].map((k) => (50 + (k * v) / 2).toFixed(2));
  // VLR lacks some numbers for some players: those come as null, and the shape goes straight past that spoke.
  const ring = (values) => values.flatMap((v, i) => (v == null ? [] : at(i, v).join())).join(" ");
  const role = series[0]?.role ?? "player";
  const behind = (s, i) =>
    s.values[i] == null
      ? `has no ${axes[i].label.toLowerCase()} numbers on VLR`
      : `beats ${s.values[i]}% of ${role}s${s.raw ? ` (${STAT_LABELS[axes[i].key]?.[0] ?? ""} ${s.raw[i]})` : ""}`;
  // The whole web answers, with the spoke the pointer is closest to.
  const aim = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const turn = Math.atan2(e.clientX - box.left - box.width / 2, box.top + box.height / 2 - e.clientY) / (2 * Math.PI);
    setOn(Math.round((turn + 1) * axes.length) % axes.length);
  };
  return (
    <div className="radar" style={{ "--size": `${size}px`, "--rows": all.length + 1 }}>
      <div className="radar-stage" onPointerDown={aim} onPointerMove={aim} onPointerLeave={(e) => e.pointerType === "mouse" && setOn(null)}>
        <div className="radar-plot">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            {[25, 50, 75, 100].map((r) => (
              <polygon key={r} className="radar-web" data-mid={r === 50 ? "" : undefined} points={ring(axes.map(() => r))} />
            ))}
            {axes.map((axis, i) => (
              <path key={axis.label} className="radar-web" data-on={on === i ? "" : undefined} d={`M50 50L${at(i, 100).join(" ")}`} />
            ))}
            {all.map((s) => (
              <polygon key={s.name} className="radar-shape" points={ring(s.values)} style={{ "--c": s.color }} />
            ))}
          </svg>
          {all.flatMap((s) =>
            s.values.map(
              (v, i) =>
                v != null && (
                  <i
                    key={s.name + i}
                    className="radar-dot"
                    data-on={on === i ? "" : undefined}
                    style={{ left: `${at(i, v)[0]}%`, top: `${at(i, v)[1]}%`, "--c": s.color }}
                  />
                ),
            ),
          )}
        </div>
        {axes.map((axis, i) => (
          <button
            key={axis.label}
            type="button"
            className="radar-axis"
            data-on={on === i ? "" : undefined}
            style={{ "--x": spokes[i][0].toFixed(3), "--y": spokes[i][1].toFixed(3) }}
            onFocus={() => setOn(i)}
            onBlur={() => setOn(null)}
            aria-label={`${axis.label}: ${all.map((s) => `${s.name} ${behind(s, i)}`).join(", ")}`}
          >
            {axis.label}
            <span>
              {all.map((s) => (
                <b key={s.name} className="ink" style={{ "--c": s.color }}>
                  {s.values[i] ?? "–"}
                </b>
              ))}
            </span>
          </button>
        ))}
      </div>
      <div className="legend">
        {all.map((s) => (
          <span key={s.name} style={{ "--c": s.color }}>
            {s.name}
          </span>
        ))}
        <span className="mid">role median</span>
      </div>
      <div className="radar-read small">
        <b>{on == null ? "Pick an axis" : axes[on].label}</b>
        {on == null ? (
          <p className="muted">to see the numbers behind it.</p>
        ) : (
          all.map((s) => (
            <p key={s.name} className="muted">
              <b className="ink" style={{ "--c": s.color }}>
                {s.name}
              </b>{" "}
              {behind(s, on)}
            </p>
          ))
        )}
      </div>
      {options.length > 0 && (
        <select className="select" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Compare with another player">
          <option value="">Compare with another {role}…</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name} · {o.team}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
