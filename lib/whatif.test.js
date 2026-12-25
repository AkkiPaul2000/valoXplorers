import assert from "node:assert/strict";
import { test } from "node:test";
import { predict } from "./model.js";
import { walk } from "./whatif.js";

const maps = ["Lotus", "Haven", "Split", "Ascent", "Sunset", "Abyss", "Summit"];
const games = (rounds) => maps.flatMap((map, i) => [0, 1].map((d) => ({ date: i * 2 + d, map, rf: rounds[i], ra: 11 })));
const lineup = (z) => ["Duelist", "Initiator", "Controller", "Sentinel"].map((role) => ({ role, roleZ: z }));
const match = {
  t1: { name: "A", rating: 2000, lineup: lineup(0.6), games: games([13, 6, 11, 13, 9, 12, 10]) },
  t2: { name: "B", rating: 1880, lineup: lineup(-0.3), games: games([8, 13, 11, 10, 13, 9, 12]) },
  h2h: { w1: 1, w2: 3, n: 4 },
  odds: [[2.3, 1.62]],
  core: { a: 0.9 },
};
const close = (a, b, eps) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test("with every factor on, the walk retraces the prediction to its headline", () => {
  const { factors, p } = predict(match);
  const { steps, p: end } = walk(factors);
  close(end, p, 1e-9);
  assert.equal(steps[0].from, 0.5);
  steps.forEach((s, i) => close(s.to - s.from, factors[i].swing, 1e-9));
});

test("switching a factor off lands within half a point of running the model without it", () => {
  const { factors, market } = predict(match);
  assert.deepEqual(
    factors.map((f) => f.key),
    ["rating", "players", "h2h", "maps", "market"],
  );
  const without = {
    rating: { ...match, t1: { ...match.t1, rating: 1800, ranked: true }, t2: { ...match.t2, rating: 1800, ranked: true } }, // says nothing
    players: { ...match, t1: { ...match.t1, lineup: [] } },
    h2h: { ...match, h2h: null },
    market: { ...match, odds: [] },
  };
  for (const [key, input] of Object.entries(without)) close(walk(factors, [key]).p, predict(input).p, 0.005);
  // Nothing left but the bookmakers: they get their share of the pool against a coin flip.
  const alone = walk(factors, ["rating", "players", "h2h", "maps"]).p;
  assert.ok(alone > market && alone < 0.5);
  close(
    walk(
      factors,
      factors.map((f) => f.key),
    ).p,
    0.5,
    1e-9,
  );
});

test("a live score that settles the match still gives a number, whatever the rounding", () => {
  for (const [end, slip] of [
    [0, -1e-16],
    [1, 1e-15],
  ]) {
    const factors = [
      { key: "rating", swing: 0.12 },
      { key: "score", swing: end - 0.62 + slip },
    ];
    close(walk(factors).p, end, 1e-9);
    close(walk(factors, ["rating"]).p, end, 1e-9);
  }
});
