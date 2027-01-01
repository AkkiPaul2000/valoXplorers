"use client";
// Your own top ten: any teams, in any order, beside what our rating makes of the same ones. It shows our top ten until you change
// something. From then on it's yours, and kept in this browser. What it works out is in lib/mine.js.
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowDown, ArrowUp, Check, ChevronDown, ChevronUp, Copy, Equal, Eraser, GripVertical, Plus, Search, Undo2, X } from "lucide-react";
import { PLACES, add, agreement, compare, listText, move, readList, remove } from "@/lib/mine";
import { useSaved } from "@/lib/saved";
import { plain } from "@/lib/search";
import { COPY } from "@/lib/site";
import { findTeams } from "@/lib/teams";
import { Logo, SectionHead, pct } from "./ui";
import { Link, reducedMotion } from "./widgets";

const KEY = "valoxplorers-top10";
const HITS = 6; // teams a search shows

const standing = (t, unranked) => (t.rank ? `#${t.rank} in ${t.region}` : unranked);
const versus = (off) => `${off ? `${Math.abs(off)} ${off > 0 ? "higher than" : "lower than"}` : "same as"} our rating`;

// How much you and the rating agree, by the share of pairs in the same order.
const WORDS = [
  [1, "The same order as our rating."],
  [0.75, "Close to our rating."],
  [0.5, "Some way from our rating."],
  [0.25, "Far from our rating."],
  [0.01, "Nearly the opposite of our rating."],
  [0, "The exact opposite of our rating."],
];

// teams: every team, best rated first: { id, name, tag, logo, region, rank, rating }. start: our top ten, as { id, name }.
export default function MyRanking({ teams, start }) {
  const [saved, change, lost] = useSaved(KEY, readList);
  const [last, setLast] = useState({}); // { id }: the team you moved or added last; { out }: the name of one you took out
  const [drag, setDrag] = useState(null); // id of the team being dragged
  const [emptied, setEmptied] = useState(null); // the list you had before you emptied it
  const [copied, setCopied] = useState(null); // did it work?
  const board = useRef(null);
  const field = useRef(null);
  const copier = useRef(null);
  const pressed = useRef({});
  const ready = saved !== undefined;
  const list = saved ?? start;
  const rows = ready ? compare(list, teams) : [];
  const none = ready && !rows.length;
  const set = (f) => change((now) => f(now ?? start));

  // Rows glide to their new places. A row is as high as its share of the list, so one place is 100%.
  const places = useRef({});
  useLayoutEffect(() => {
    const before = places.current;
    places.current = Object.fromEntries(rows.map((t, i) => [t.id, i]));
    if (reducedMotion()) return;
    rows.forEach((t, i) => {
      const way = before[t.id] - i;
      const from = [{ translate: `0 ${way * 100}%` }, { translate: "0 0" }];
      if (way) board.current.children[i].animate(from, { duration: 280, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
    });
  });

  const put = (id, to) => {
    set((now) => move(now, id, to));
    setLast({ id });
  };
  // A press moves the row away from under the pointer. Pressing on in the same spot means that team again, not the one that's there now,
  // which would only swap the two back.
  const step = (e, id, way) => {
    const was = pressed.current;
    const again = e.detail > 0 && was.way === way && e.timeStamp - was.at < 2000 && Math.hypot(e.clientX - was.x, e.clientY - was.y) < 20;
    const team = again ? was.id : id;
    const to = list.findIndex((t) => t.id === team) + way;
    pressed.current = { id: team, way, at: e.timeStamp, x: e.clientX, y: e.clientY };
    if (list[to]) put(team, to);
  };
  const takeOut = (e, { id, name }, i) => {
    flushSync(() => {
      set((now) => remove(now, id));
      setLast({ out: name });
    });
    if (e.detail) return;
    // The button is gone with its row: whoever uses the keyboard goes on with the next one.
    const left = board.current.querySelectorAll(".mine-out");
    (left[Math.min(i, left.length - 1)] ?? field.current).focus();
  };
  const empty = () => {
    setEmptied(list);
    setLast({});
    change(() => []);
  };
  const text = () => listText(rows, `${location.origin}${COPY ?? ""}/rankings`);
  const copy = async () => {
    const done = await navigator.clipboard?.writeText(text()).then(
      () => true,
      () => false,
    );
    setCopied(!!done);
    if (done) setTimeout(() => setCopied(null), 2000);
  };

  const at = rows.findIndex((t) => t.id === last.id);
  const news = last.out ? `${last.out} is out.` : at < 0 ? "" : `${rows[at].name} is #${at + 1}${rows[at].ours ? `, ${versus(rows[at].off)}` : ""}.`;
  return (
    <section className="stack" id="mine">
      <SectionHead
        title="Your top 10"
        sub={
          lost
            ? "Your browser doesn't let us save the list, so it's gone when you close this page. Copy it if you want to keep it."
            : "Put teams in your own order and see how far you are from our rating. Saved in this browser only."
        }
      >
        <div className="row">
          {!none && (
            <button ref={copier} type="button" className="btn" onClick={copy}>
              {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copied" : "Copy as text"}
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={none ? () => change(() => emptied) : empty}
            style={{ visibility: none && !emptied ? "hidden" : undefined }}
          >
            {none ? <Undo2 size={16} /> : <Eraser size={16} />} {none ? "Undo" : saved ? "Clear" : "Start with nothing"}
          </button>
        </div>
      </SectionHead>
      <div className="card mine">
        {copied === false && (
          <div className="mine-text">
            <label>
              <span className="small">Your browser doesn&apos;t let a button copy. Here&apos;s the text, selected and ready to copy.</span>
              <textarea className="input" readOnly rows={rows.length + 2} value={text()} autoFocus onFocus={(e) => e.target.select()} />
            </label>
            <button
              type="button"
              className="btn"
              onClick={(e) => {
                setCopied(null);
                if (!e.detail) copier.current.focus(); // from the keyboard, as in takeOut
              }}
            >
              Done
            </button>
          </div>
        )}
        <div className="mine-top">
          <Verdict
            rows={rows}
            ready={ready}
            ours={!saved}
            onStart={(e) => {
              change(() => null);
              if (!e.detail) field.current.focus();
            }}
          />
          <Finder
            teams={teams}
            list={list}
            field={field}
            onAdd={(t) => {
              set((now) => add(now, t));
              setLast({ id: t.id });
              setEmptied(null);
            }}
          />
        </div>
        <p className="sr-only" aria-live="polite">
          {news}
        </p>
        <div className="mine-board">
          <b className="mine-label">Your order</b>
          <ol
            ref={board}
            role="list"
            aria-label="Your top 10"
            onDragOver={(e) => {
              if (!drag) return;
              e.preventDefault();
              const box = e.currentTarget.getBoundingClientRect();
              const to = Math.min(rows.length - 1, Math.floor(((e.clientY - box.top) / box.height) * PLACES));
              if (rows[to].id !== drag) put(drag, to);
            }}
            onDrop={(e) => e.preventDefault()}
          >
            {rows.map((t, i) => (
              <li
                key={t.id}
                draggable
                data-way={Math.sign(t.off)}
                data-drag={drag === t.id ? "" : undefined}
                data-last={i === at ? "" : undefined}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", t.name);
                  e.dataTransfer.effectAllowed = "move";
                  setDrag(t.id);
                }}
                onDragEnd={() => setDrag(null)}
              >
                <div>
                  <GripVertical className="mine-grip" size={16} aria-hidden="true" />
                  <b className="place" data-place={i + 1}>
                    {i + 1}
                  </b>
                  <Logo src={t.logo} size={32} />
                  <span className="mine-who">
                    {t.ours ? (
                      <Link href={`/team/${t.id}`} prefetch={false} draggable={false} className="clamp2">
                        {t.name}
                      </Link>
                    ) : (
                      <a className="clamp2">{t.name}</a>
                    )}
                    <small>
                      {t.ours ? (
                        <>
                          <span className="mine-ours">Rated #{t.ours} here · </span>
                          {standing(t, "No match in 120 days")}
                        </>
                      ) : (
                        "We have no matches of theirs any more"
                      )}
                    </small>
                  </span>
                  {t.ours && <Off off={t.off} />}
                  <span className="mine-tools">
                    <button type="button" aria-label={`Move ${t.name} up`} aria-disabled={i === 0} onClick={(e) => step(e, t.id, -1)}>
                      <ChevronUp size={20} />
                    </button>
                    <button type="button" aria-label={`Move ${t.name} down`} aria-disabled={i === rows.length - 1} onClick={(e) => step(e, t.id, 1)}>
                      <ChevronDown size={20} />
                    </button>
                    <button type="button" className="mine-out" aria-label={`Take ${t.name} out`} onClick={(e) => takeOut(e, t, i)}>
                      <X size={17} />
                    </button>
                  </span>
                </div>
              </li>
            ))}
            {Array.from({ length: PLACES - rows.length }, (_, i) => (
              <li key={rows.length + i} className="mine-free">
                <div>
                  <b className="place">{rows.length + i + 1}</b>
                  {ready && !i && (
                    <button type="button" className="stretch" onClick={() => field.current.focus()}>
                      <Plus size={16} /> Add a team
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ol>
          <Rating rows={rows} />
        </div>
      </div>
    </section>
  );
}

// The sign of the difference.
function Off({ off }) {
  const Icon = off > 0 ? ArrowUp : off < 0 ? ArrowDown : Equal;
  return (
    <span className="mine-off">
      <Icon size={13} strokeWidth={3} aria-hidden="true" />
      {off !== 0 && Math.abs(off)} <span>{versus(off).replace(/^\d+ /, "")}</span>
    </span>
  );
}

// How far you and the rating agree, or what to do first. ours: the list is still our own top ten.
function Verdict({ rows, ready, ours, onStart }) {
  const { same, pairs, share } = agreement(rows);
  const far = rows.reduce((a, b) => (Math.abs(b.off) > Math.abs(a?.off ?? 0) ? b : a), null);
  const [title, words] = !ready
    ? []
    : ours
      ? ["This is our top ten. Make it yours.", "Move a team, take one out or look for another. From your first change on it's your list."]
      : !rows.length
        ? ["Ten empty places."]
        : !pairs
          ? rows.length > 1
            ? ["Nothing to compare yet.", "Our rating has these teams level, or doesn't know them any more."]
            : ["One is a start.", "From two teams on you see how far you and the rating agree."]
          : [
              WORDS.find(([least]) => share >= least)[1],
              `${same} of ${pairs} pairs of teams ${same === 1 ? "is" : "are"} in the same order.${far ? ` You're furthest apart on ${far.name}.` : ""}`,
            ];
  return (
    <div className="mine-verdict">
      {share != null && <b className="hl">{pct(share)}</b>}
      <p>
        <b>{title}</b>
        <span className="small muted">{words}</span>
        {ready && !ours && !rows.length && (
          <button type="button" className="btn primary" onClick={onStart}>
            Start from our top ten
          </button>
        )}
      </p>
    </div>
  );
}

// Any team, by name or tag. Enter takes the first one unless it's in your list, arrow keys walk to the others.
function Finder({ teams, list, field, onAdd }) {
  const [q, setQ] = useState("");
  const all = useMemo(() => teams.map((t) => ({ ...t, players: [] })), [teams]); // findTeams also looks at players, where it has them
  const words = plain(q);
  const found = words ? findTeams(all, words) : [];
  const hits = found.slice(0, HITS).map(({ team }) => ({ ...team, place: list.findIndex((t) => t.id === team.id) + 1 }));
  const take = (t) => {
    onAdd(t);
    setQ("");
    field.current.focus();
  };
  const walk = (e) => {
    if (e.key === "Escape") setQ("");
    const way = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!way) return;
    e.preventDefault();
    const stops = [...e.currentTarget.querySelectorAll("input, button:enabled")];
    stops[stops.indexOf(e.target) + way]?.focus();
  };
  return (
    <form
      className="mine-find"
      onKeyDown={walk}
      onSubmit={(e) => {
        e.preventDefault();
        if (hits[0] && !hits[0].place) take(hits[0]);
      }}
    >
      <label className="search">
        <Search size={16} />
        <input
          ref={field}
          className="input"
          type="search"
          placeholder="Add a team"
          aria-label="Add a team, by name or tag"
          autoComplete="off"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      <span className="sr-only" aria-live="polite">
        {words && (found.length === 1 ? "1 team found" : `${found.length || "No"} teams found${found.length > HITS ? `, the closest ${HITS} listed` : ""}`)}
      </span>
      {words && (
        // A press on a team mustn't take the focus from the field, or the list would close under it.
        <ul className="mine-hits" onMouseDown={(e) => e.preventDefault()}>
          {hits.map((t) => (
            <li key={t.id}>
              <button type="button" disabled={t.place > 0} onClick={() => take(t)}>
                <Logo src={t.logo} size={28} />
                <span className="grow">
                  <b className="ellipsis">{t.name}</b>
                  <small>{t.place ? `Already your #${t.place}` : standing(t, `${t.region}, no match in 120 days`)}</small>
                </span>
                <b className="display">{t.rating}</b>
              </button>
            </li>
          ))}
          {!hits.length && <li className="small muted">No team has that name or tag.</li>}
          {list.length === PLACES && hits.some((t) => !t.place) && (
            <li className="tiny muted">All ten places are taken, so a new team comes in for {list.at(-1).name}, your #10.</li>
          )}
        </ul>
      )}
    </form>
  );
}

// The same teams in the order of our rating, and a line to each from its place in yours: the more they cross, the less you agree.
// Only for the eyes, and where there's room for it: the rows say it in words.
function Rating({ rows }) {
  const rated = rows.map((t, i) => ({ ...t, i })).filter((t) => t.ours);
  const y = (place) => place + 0.5;
  return (
    <div className="mine-rating" aria-hidden="true">
      <svg viewBox={`0 0 100 ${PLACES}`} preserveAspectRatio="none">
        {/* Always in the same order: a line that moves in the document jumps instead of bending. */}
        {rated
          .toSorted((a, b) => a.id - b.id)
          .map((t) => (
            <path key={t.id} data-way={Math.sign(t.off)} d={`M0 ${y(t.i)}C50 ${y(t.i)} 50 ${y(t.ours - 1)} 100 ${y(t.ours - 1)}`} />
          ))}
      </svg>
      {rated.length > 0 && <b className="mine-label">Our rating</b>}
      <ol>
        {rated
          .toSorted((a, b) => a.ours - b.ours)
          .map((t) => (
            <li key={t.id} data-way={Math.sign(t.off)}>
              <b className="place">{t.ours}</b>
              <Logo src={t.logo} size={26} />
              <span className="grow ellipsis">{t.name}</span>
              <b className="display">{t.rating}</b>
            </li>
          ))}
      </ol>
    </div>
  );
}
