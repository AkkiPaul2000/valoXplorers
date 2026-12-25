import assert from "node:assert/strict";
import { test } from "node:test";
import { correlation, median, nameTags, spread, ticks, toward } from "./dots.js";

test("median takes the middle, or halfway between the middle two", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([7]), 7);
});

test("correlation runs from −1 to 1 and is 0 when a stat never changes", () => {
  assert.ok(Math.abs(correlation([1, 2, 3], [10, 20, 30]) - 1) < 1e-9);
  assert.ok(Math.abs(correlation([1, 2, 3], [3, 2, 1]) + 1) < 1e-9);
  assert.equal(correlation([1, 2, 3], [5, 5, 5]), 0);
});

test("ticks are round numbers inside the range", () => {
  assert.deepEqual(ticks(142, 280, 8), [160, 180, 200, 220, 240, 260, 280]);
  assert.deepEqual(ticks(0.58, 0.81, 6), [0.6, 0.65, 0.7, 0.75, 0.8]);
  assert.deepEqual(ticks(0.63, 1.63, 5), [0.8, 1, 1.2, 1.4, 1.6]);
});

test("spread uncovers dots that share a place and leaves the others alone", () => {
  const crowd = (n) => Array.from({ length: n }, () => ({ x: 100, y: 100 }));
  const out = spread([...crowd(12), { x: 300, y: 50 }], 10);
  assert.deepEqual(
    [out[0], out[12]],
    [
      { x: 100, y: 100 },
      { x: 300, y: 50 },
    ],
  );
  out.forEach((a, i) => out.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 9.9)));
  assert.ok(
    spread(crowd(60), 10).every((p) => Math.hypot(p.x - 100, p.y - 100) < 20.01),
    "nobody moves far, however crowded it gets",
  );
});

test("in a strip dots only move up and down", () => {
  const out = spread(
    [
      { x: 5, y: 20 },
      { x: 5, y: 20 },
      { x: 8, y: 20 },
    ],
    10,
    true,
  );
  assert.deepEqual(
    out.map((p) => p.x),
    [5, 5, 8],
  );
  assert.equal(new Set(out.map((p) => p.y)).size, 3);
  const crowd = spread(
    Array.from({ length: 40 }, () => ({ x: 100, y: 100 })),
    10,
    1.5,
  );
  assert.ok(
    crowd.every((p) => p.x === 100 && Math.abs(p.y - 100) <= 15.01),
    "and never out of it",
  );
});

test("an arrow key leads to the nearest dot on that side", () => {
  const [a, b, c, d] = [
    { x: 0, y: 0 },
    { x: 10, y: 4 },
    { x: 30, y: 0 },
    { x: 0, y: -20 },
  ];
  assert.equal(toward([a, b, c, d], a, 1, 0), b);
  assert.equal(toward([a, b, c, d], b, 1, 0), c);
  assert.equal(toward([a, b, c, d], a, 0, -1), d);
  assert.equal(toward([a, b, c, d], a, -1, 0), null);
  assert.equal(toward([a, { x: 3, y: 12 }, c], a, 1, 0), c, "more down than right isn't right");
});

test("names stay on the plane, off each other and off other dots", () => {
  const at = (id, x, y, weight) => ({ id, name: "Someone", x, y, weight });
  assert.deepEqual(nameTags([at("a", 20, 50, 1), at("b", 290, 50, 2)], 300, 5), { a: "right", b: "left" });
  assert.deepEqual(nameTags([at("a", 20, 50, 1), at("b", 40, 50, 0)], 300, 5), {}); // b is in the way, and a is too near the edge to go left
  assert.deepEqual(nameTags([at("a", 100, 50, 3), at("b", 100, 55, 2), at("c", 100, 60, 1)], 300, 5), { a: "right", b: "left" }); // no side left for c
});
