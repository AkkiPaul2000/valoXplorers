import test from "node:test";
import assert from "node:assert/strict";
import { dateRange, season } from "./season.js";

const at = (day) => Date.parse(`${day}T00:00Z`);
const NOW = at("2026-10-12");
const event = (id, start, end, prizeValue = 100, name = `Cup ${id}`) => ({ id, start: at(start), end: at(end), name, prizeValue });

test("the richest few of late only, and no two share a lane at the same time", () => {
  const events = Array.from({ length: 30 }, (_, i) => event(i, `2026-09-0${1 + (i % 9)}`, `2026-09-${10 + (i % 17)}`, i, `Tournament number ${i}`));
  const s = season([...events, event("old", "2026-01-01", "2026-02-01", 9e9)], NOW, 14);
  assert.deepEqual(
    s.items.map((e) => e.prizeValue).sort((a, b) => a - b),
    Array.from({ length: 14 }, (_, i) => 16 + i),
  );
  for (const x of s.items)
    for (const y of s.items)
      if (x !== y && x.lane === y.lane) assert.ok(Math.abs(x.start - y.start) / 864e5 >= Math.min(x.span, y.span), `${x.id} and ${y.id} overlap`);
  for (const e of s.items) assert.ok(s.to >= e.start + e.span * 864e5, `the strip reaches past ${e.id}`);
  assert.equal(season([], NOW), null);
});

test("a length counts both ends", () => {
  const s = season([event("a", "2026-10-14", "2026-10-16"), event("b", "2026-10-20", "2026-10-20")], NOW);
  assert.deepEqual(
    s.items.map((e) => e.days),
    [3, 1],
  );
});

test("ranges get spaces between two dates, none before a bare day, and a year when it isn't this one", () => {
  const range = (a, b) => dateRange(at(a), b && at(b), NOW);
  assert.equal(range("2026-09-24", "2026-10-18"), "Sep 24 – Oct 18");
  assert.equal(range("2026-10-14", "2026-10-16"), "Oct 14–16");
  assert.equal(range("2026-10-18", "2026-10-18"), "Oct 18");
  assert.equal(range("2026-12-28", "2027-01-09"), "Dec 28 – Jan 9");
  assert.equal(range("2025-03-01", "2025-03-09"), "Mar 1–9, 2025");
  assert.equal(dateRange(null), "");
});
