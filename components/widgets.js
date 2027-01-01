"use client";
// Small interactive pieces. Each renders something sensible on the server and enhances after hydration.
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { flushSync } from "react-dom";
import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Ellipsis, Moon, Sun } from "lucide-react";
import { ticks } from "@/lib/dots";
import { COPY, DUE, LIVE_NOW, THEME_BAR, THEME_KEY, span } from "@/lib/site";
import { STAT_LABELS, longDate, shortDate } from "./ui";

export const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Navigation ----------

// next/link that prefetches a page when the visitor reaches for its link (hover, focus, touch) rather than as soon as
// the link is in view, and never with prefetch={false}. For a prefetch our server builds the whole page, lists show
// dozens of links at once, and Next prefetches all of them again after each refresh.
function AppLink({ prefetch, onMouseEnter, onMouseLeave, onFocus, onBlur, onTouchStart, ...props }) {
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

// Next's router can't read the files of the copy on GitHub Pages, so there a link loads the whole page. To what isn't in the copy
// there's no link: scripts/copy.mjs takes those out of the HTML, and for the cards that the team finder draws later PAGES has what there is.
function CopyLink({ prefetch, href, ...props }) {
  const here = href.startsWith("/");
  const gone = here && globalThis.PAGES && !globalThis.PAGES.has(href.split("#")[0]);
  return <a {...props} href={gone ? undefined : here ? COPY + href : href} />;
}

export const Link = COPY ? CopyLink : AppLink;

// What that copy says instead of a page it doesn't have. It also takes off a slash at the end, which Next's server does by
// itself, but only once: GitHub Pages puts it back when there's a folder of that name.
export function NotInCopy() {
  useEffect(() => {
    const path = location.pathname;
    if (path.endsWith("/") && document.referrer !== location.href) location.replace(path.slice(0, -1));
  }, []);
  return <p className="muted">This copy of the site has what&apos;s coming up and what was played lately, and nothing at this address.</p>;
}

// Detail pages light up the section they belong to.
const PARENT = { "/match/": "/matches", "/results": "/matches", "/event/": "/events", "/player/": "/players", "/team/": "/teams" };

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

// The reader's clock, to the minute; null until the page is ready.
const noClock = () => null;
const everyMinute = (tell) => {
  const id = setInterval(tell, 60000);
  return () => clearInterval(id);
};
const minute = () => Math.floor(Date.now() / 60000) * 60000;
export const useClock = () => useSyncExternalStore(everyMinute, minute, noClock);

// When a match starts: "in 9h 47m". from: the server's clock, which the first text goes by.
export function startsIn(ts, now) {
  const left = span(ts - now);
  return left ? `in ${left}` : DUE;
}
export const StartsIn = ({ ts, from }) => startsIn(ts, useClock() ?? from);

// Matches under the days they're played on: the reader's, and until the page is ready UTC's. from: the server's clock, if it
// made the page just now. items: { id, time, event: its slug, row }
const DAY = 86400000;
export function Days({ items, from }) {
  const clock = useClock();
  const now = clock ?? from;
  const day = (t) => new Date(t).toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric", timeZone: clock ? undefined : "UTC" });
  const near = now ? { [day(now - DAY)]: "Yesterday", [day(now)]: "Today", [day(now + DAY)]: "Tomorrow" } : {};
  const days = {};
  for (const m of items) (days[day(m.time)] ??= []).push(m);
  return Object.entries(days).map(([name, list]) => (
    <section key={name} className="day" data-e={[...new Set(list.map((m) => m.event))].join(" ")}>
      <h2 className="day-label">
        {near[name] ?? name} {near[name] && <small>{name}</small>}
      </h2>
      {list.map((m) => (
        <Fragment key={m.id}>{m.row}</Fragment>
      ))}
    </section>
  ));
}

const UNITS = [
  [DAY, "days"],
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
        <span className="live-dot" /> {COPY ? LIVE_NOW : "Starting now"}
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

// Keeps an open page current: a minute after the matches were (at), then every minute, while the tab is visible and online, it
// comes from our server again. A HEAD request goes first, because a refresh that fails makes Next load the whole page anew, and
// with the server down that's an error page. The copy is a file: there the page is loaded again once GitHub has the next one.
export function AutoRefresh({ at }) {
  const router = useRouter();
  const [age, setAge] = useState(null);
  const next = useRef(0);
  useEffect(() => {
    let gone = false;
    const born = Math.min(at ?? Infinity, Date.now()); // the reader's clock can be behind ours
    const tick = async () => {
      if (document.hidden) return;
      const now = Date.now();
      setAge(now - born);
      if (!navigator.onLine || now < next.current || now - born < 60000) return;
      if (COPY && now - performance.timeOrigin < 600000) return; // just opened: GitHub lets browsers keep a page for 10 minutes
      next.current = now + (COPY ? 600000 : 60000);
      const res = await fetch(COPY ? location.href : "/icon.svg", { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(9000) }).catch(() => null);
      if (gone || !res?.ok) return;
      if (!COPY) router.refresh();
      else if (Date.parse(res.headers.get("last-modified")) > Date.parse(document.lastModified)) location.reload();
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => {
      gone = true;
      clearInterval(id);
    };
  }, [at, router]);
  const [ms, unit] = UNITS.find(([size]) => age >= size) ?? UNITS.at(-1);
  // Hidden until there is an age and the browser knows it, but there from the start so nothing moves when it appears.
  return (
    <span className={COPY ? "tiny muted" : "tiny dim"} style={{ visibility: !at || age == null ? "hidden" : undefined }}>
      Updated {Math.floor(age / ms)}
      {unit[0]} ago{COPY && ", renewed every few hours"}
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
  const layer = document.createElement("div");
  layer.className = "sparks";
  document.body.append(layer);
  setTimeout(() => layer.remove(), 1300);
  for (let i = 0; i < 26; i += 1) {
    const dot = document.createElement("i");
    dot.className = "spark";
    dot.style.cssText = `left:${x}px;top:${y}px;background:${colors[i % colors.length]}`;
    layer.append(dot);
    const angle = Math.random() * 2 * Math.PI;
    const far = 40 + Math.random() * 110;
    const at = (reach, drop, scale) => ({
      transform: `translate(${Math.cos(angle) * far * reach}px, ${Math.sin(angle) * far * reach + drop}px) scale(${scale})`,
    });
    dot.animate([at(0, 0, 1), { ...at(1, -40, 0.5 + Math.random()), easing: "ease-in" }, at(1.25, 150, 0)], {
      duration: 800 + Math.random() * 500,
      easing: "cubic-bezier(0.1, 0.8, 0.3, 1)",
    });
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

// Words set as wide as the box they're in (.cover), one a line: short ones wide, long ones narrow, which is what the display
// font is made for. The box is 160 × 90 with a 9 margin; a letter is about 0.0067 of the font size wide per percent of
// stretch and 0.68 high.
export function Poster({ words }) {
  let y = 79;
  const lines = words.toReversed().map((word) => {
    const size = Math.min(words.length > 1 ? 47 : 84, 142 / (0.335 * word.length));
    const line = { word, y, size, stretch: Math.min(150, Math.max(50, 142 / (0.0067 * size * word.length))) };
    y -= size * 0.68 + 8;
    return line;
  });
  return (
    <svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMax" aria-hidden="true">
      {lines.map((l) => (
        <text
          key={l.word}
          x="9"
          y={l.y.toFixed(1)}
          textLength="142"
          lengthAdjust="spacingAndGlyphs"
          style={{ fontSize: `${l.size.toFixed(1)}px`, fontStretch: `${l.stretch.toFixed()}%` }}
        >
          {l.word}
        </text>
      ))}
    </svg>
  );
}

// The browser looks for an address's #section before the page has streamed in, and doesn't find it.
let landed = false;
export function Landing() {
  useEffect(() => {
    if (!landed) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    landed = true;
  }, []);
  return null;
}

// ---------- Filtering ----------

// What's chosen in a view, kept in the address after "#", so Back returns to the same view and it can be shared. start: each choice
// before there is one. fits: whether a value from the address makes sense for a key.
export function useAddress(start, fits) {
  const [state, setState] = useState(start);
  const own = useRef(null); // the last hash read or written: only another one is news, or it would undo what was typed meanwhile
  useLayoutEffect(() => {
    const read = () => {
      const hash = location.hash.slice(1);
      if (hash === own.current) return;
      own.current = hash;
      const saved = [...new URLSearchParams(hash)].filter(([key, value]) => Object.hasOwn(start, key) && fits(key, value));
      setState({ ...start, ...Object.fromEntries(saved) });
    };
    // For a link to this page no other event fires, and Next changes the address where React doesn't allow an update yet.
    const later = () => queueMicrotask(read);
    read();
    window.navigation?.addEventListener("currententrychange", later);
    return () => window.navigation?.removeEventListener("currententrychange", later);
  }, []);
  useEffect(() => {
    const hash = new URLSearchParams(Object.entries(state).filter(([key, value]) => value !== start[key])).toString();
    if (hash === location.hash.slice(1)) return undefined;
    const id = setTimeout(() => {
      own.current = hash;
      history.replaceState(null, "", hash ? `#${hash}` : location.pathname);
    }, 250);
    return () => clearTimeout(id);
  }, [state]);
  return [state, (change) => setState((s) => ({ ...s, ...change }))];
}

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
          <button key={o.value} type="button" aria-pressed={value === o.value} disabled={o.count === 0} onClick={() => setValue(o.value)}>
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
// numbers behind it. axes: [{ key, label }]; series: [{ name, role, color, values, raw }]; options: players to compare with
export function RadarChart({ axes, series, options = [], size = 320 }) {
  const [pick, setPick] = useState("");
  const [on, setOn] = useState(null); // the spoke being read
  const other = options.find((o) => o.id === pick);
  const all = other ? [...series, { ...other, color: "var(--t2)" }] : series;
  const spokes = axes.map((_, i) => [Math.sin((i * 2 * Math.PI) / axes.length), -Math.cos((i * 2 * Math.PI) / axes.length)]);
  const at = (i, v) => spokes[i].map((k) => (50 + (k * v) / 2).toFixed(2));
  const ring = (values) => values.map((v, i) => at(i, v).join()).join(" ");
  const role = series[0]?.role ?? "player";
  const behind = (s, i) => `beats ${s.values[i]}% of ${role}s${s.raw ? ` (${STAT_LABELS[axes[i].key]?.[0] ?? ""} ${s.raw[i]})` : ""}`;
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
            s.values.map((v, i) => (
              <i
                key={s.name + i}
                className="radar-dot"
                data-on={on === i ? "" : undefined}
                style={{ left: `${at(i, v)[0]}%`, top: `${at(i, v)[1]}%`, "--c": s.color }}
              />
            )),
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
                  {s.values[i]}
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
