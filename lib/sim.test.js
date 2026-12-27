import assert from "node:assert/strict";
import { test } from "node:test";
import { seriesChance } from "./model.js";
import { dropDots, wholes } from "./sim.js";

const scoresFor = (q, bo) => Object.entries(seriesChance(Array(bo).fill(q), bo).scores).map(([score, prob]) => ({ score, prob }));

test("a hundred dots land, every one inside the stage, whatever the chances", () => {
  for (const [q, bo] of [
    [0.54, 3],
    [0.5, 5],
    [0.97, 3],
    [0.03, 5],
    [0.6, 1],
  ]) {
    const { dots, cols, wins } = dropDots(scoresFor(q, bo));
    assert.equal(dots.length, 100);
    assert.equal(
      cols.reduce((n, c) => n + c.n, 0),
      100,
    );
    assert.equal(wins, dots.filter((d) => d.side === 1).length);
    assert.ok(
      dots.every((d) => d.x >= -1 && d.x <= 97 && d.y >= 17 && d.y <= 73),
      `q ${q} bo${bo}`,
    );
  }
});

test("columns run from team 1's cleanest win to team 2's, each with its dots over it", () => {
  const { cols, dots } = dropDots(scoresFor(0.5, 3));
  assert.deepEqual(
    cols.map((c) => [c.side, c.label]),
    [
      [1, "2–0"],
      [1, "2–1"],
      [2, "2–1"],
      [2, "2–0"],
    ],
  );
  assert.deepEqual(
    cols.map((c) => c.x),
    [12.5, 37.5, 62.5, 87.5],
  );
  for (const c of cols) assert.equal(dots.filter((d) => d.side === c.side && Math.abs(d.x + 2.8 - c.x) < 12.5).length, c.n);
  assert.equal(new Set(dots.map((d) => `${d.x} ${d.y}`)).size, 100, "no dot hides another");
});

test("runs average out at the model's own chance", () => {
  const scores = scoresFor(0.56, 3);
  const p = scores.filter((s) => s.score.startsWith("2")).reduce((a, s) => a + s.prob, 0);
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const runs = Array.from({ length: 400 }, () => dropDots(scores, random).wins / 100);
  assert.ok(Math.abs(runs.reduce((a, b) => a + b, 0) / runs.length - p) < 0.01);
});

test("rounded chances still add up to 100", () => {
  assert.deepEqual(wholes([0.474, 0.314, 0.114, 0.098]), [47, 31, 12, 10]);
  assert.deepEqual(wholes([0.29, 0.71]), [29, 71]);
  assert.deepEqual(wholes([1, 0]), [100, 0]);
});
