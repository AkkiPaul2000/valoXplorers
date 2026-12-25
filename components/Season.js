"use client";
// The season on one strip: each tournament over the days it runs, one dot a day, filled up to today. The page is cached,
// so the server can't know what day it is for whoever opens it: "today" is drawn once the page is open.
import { useEffect, useRef, useState } from "react";
import { Link } from "./widgets";
import { dateRange } from "@/lib/season";
import { Orb, STATUS } from "./ui";

const DAY = 864e5;
const PX = 10; // one day; also in .season

export default function Season({ from, to, lanes, items }) {
  const box = useRef(null);
  const [today, setToday] = useState(null); // days from the left edge
  const [tab, setTab] = useState(() =>
    Math.max(
      0,
      items.findIndex((e) => e.status === "ongoing"),
    ),
  ); // the strip is one tab stop; arrow keys move along it
  useEffect(() => {
    const at = (Date.now() - from) / DAY;
    setToday(at);
    box.current.scrollLeft = at * PX - box.current.clientWidth / 2;
  }, [from]);
  const move = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    e.currentTarget.querySelectorAll("a")[tab + step]?.focus();
  };
  const days = (t) => (t - from) / DAY;
  const months = [];
  for (let t = from; t < to;) {
    const d = new Date(t);
    const next = Math.min(to, Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
    months.push({ t, len: (next - t) / DAY, name: d.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" }) });
    t = next;
  }
  return (
    <div className="season-scroll" ref={box}>
      <ol className="season" style={{ "--days": days(to), "--lanes": lanes, "--today": today ?? undefined }} onKeyDown={move}>
        {months.map((m) => (
          <li key={m.t} className="month" style={{ "--at": days(m.t), "--len": m.len }} aria-hidden="true">
            <span>{m.name}</span>
          </li>
        ))}
        {today > 0 && today < days(to) && (
          <li className="today" style={{ "--at": today }} aria-hidden="true">
            <b>Today</b>
          </li>
        )}
        {items.map((e, i) => (
          <li key={e.id} style={{ "--at": days(e.start), "--len": e.days, "--span": e.span, "--lane": e.lane, "--c": STATUS[e.status].color }}>
            <Link
              href={`/event/${e.id}`}
              prefetch={false}
              tabIndex={i === tab ? 0 : -1}
              onFocus={() => setTab(i)}
              title={`${e.name} · ${dateRange(e.dates)}`}
              aria-label={`${e.name}, ${e.dates.replace("—", " to ")}, ${e.status}`}
            >
              <span>
                <Orb src={e.logo} size={22} name={e.name} />
                <b className="ellipsis">{e.name}</b>
              </span>
              <i data-past={e.status === "completed" ? "" : undefined} data-open={e.end ? undefined : ""} />
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
