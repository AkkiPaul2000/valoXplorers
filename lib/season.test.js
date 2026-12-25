import test from "node:test";
import assert from "node:assert/strict";
import { dateRange, season } from "./season.js";

const event = (id, status, dates, name = `Cup ${id}`, prizeValue = 100) => ({ id, status, dates, name, prizeValue });
const day = (t) => t && new Date(t).toISOString().slice(0, 10);
const place = (events, now, most) => {
  const s = season(events, Date.parse(now), most);
  return Object.fromEntries(s.items.map((e) => [e.id, [day(e.start), day(e.end)]]));
};

const LIST = [
  event("champions", "ongoing", "Sep 24—Oct 18"),
  event("open", "ongoing", "Sep 12—TBD"),
  event("short", "upcoming", "Oct 14—16"),
  event("winter", "upcoming", "Dec 28—Jan 9"),
  event("spring", "upcoming", "Feb 3"),
  event("today", "upcoming", "Oct 12—Nov 15"),
  event("done", "completed", "Oct 10—12"),
  event("old", "completed", "Dec 1—Jan 20"),
];
const WANT = {
  champions: ["2026-09-24", "2026-10-18"],
  open: ["2026-09-12", null],
  short: ["2026-10-14", "2026-10-16"],
  winter: ["2026-12-28", "2027-01-09"],
  spring: ["2027-02-03", "2027-02-03"],
  today: ["2026-10-12", "2026-11-15"],
  done: ["2026-10-10", "2026-10-12"],
  old: ["2025-12-01", "2026-01-20"],
};

test("the status settles the year, also for a list saved months ago", () => {
  assert.deepEqual(place(LIST, "2026-10-12T15:00Z"), WANT);
  assert.deepEqual(place(LIST, "2026-12-24T15:00Z"), WANT);
});

test("dates that can't be placed are handed back, not guessed", () => {
  const s = season([...LIST, event("nations", "upcoming", "Nov 1—TBD", "Nations Cup 2027"), event("none", "upcoming", "TBD")], Date.parse("2026-10-12T15:00Z"));
  assert.deepEqual(s.unsure.map((e) => e.id).sort(), ["nations", "none"]);
  assert.equal(season([event("none", "upcoming", "TBD")], Date.now()), null);
});

test("the richest few only, and no two share a lane at the same time", () => {
  const events = Array.from({ length: 30 }, (_, i) => event(i, "completed", `Sep ${1 + (i % 9)}—${10 + (i % 17)}`, `Tournament number ${i}`, i));
  const s = season(events, Date.parse("2026-10-12T15:00Z"), 14);
  assert.deepEqual(
    s.items.map((e) => e.prizeValue).sort((a, b) => a - b),
    Array.from({ length: 14 }, (_, i) => 16 + i),
  );
  for (const x of s.items)
    for (const y of s.items)
      if (x !== y && x.lane === y.lane) assert.ok(Math.abs(x.start - y.start) / 864e5 >= Math.min(x.span, y.span), `${x.id} and ${y.id} overlap`);
});

test("a length counts both ends, and the strip reaches past every name and day", () => {
  const s = season(LIST, Date.parse("2026-10-12T15:00Z"));
  const days = Object.fromEntries(s.items.map((e) => [e.id, e.days]));
  assert.deepEqual([days.short, days.spring, days.champions], [3, 1, 25]);
  assert.ok(days.open > 30, "still open: past today");
  for (const e of s.items) assert.ok(s.to >= e.start + e.span * 864e5, e.id);
});

test("ranges get spaces between two dates, none before a bare day", () => {
  assert.deepEqual(["Sep 24—Oct 18", "Oct 14—16", "Oct 18—TBD", "Oct 7–18", "Oct 18"].map(dateRange), [
    "Sep 24 – Oct 18",
    "Oct 14–16",
    "Oct 18 – TBD",
    "Oct 7–18",
    "Oct 18",
  ]);
});
