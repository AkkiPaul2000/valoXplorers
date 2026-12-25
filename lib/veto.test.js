import assert from "node:assert/strict";
import { test } from "node:test";
import { simulateVeto } from "./model.js";
import { finishVeto } from "./veto.js";

const edges = { A: 1, B: 0.5, C: 0.2, D: 0, E: -0.2, F: -0.5, G: -1 };
const pool = Object.keys(edges);
const worth = (map, team) => edges[map] * (team === 2 ? -1 : 1);
const script = (bo) => simulateVeto(pool, worth, bo).filter((s) => s.action !== "decider");
const short = (steps) => steps.map((s) => `${s.team}${s.action[0]}${s.map}`).join(" ");

test("with nothing played, or the model's own opening played, it is the model's veto", () => {
  for (const bo of [1, 3, 5]) {
    const model = simulateVeto(pool, worth, bo);
    assert.equal(short(finishVeto([], script(bo), pool, worth)), short(model));
    assert.equal(short(finishVeto(model.slice(0, 2), script(bo), pool, worth)), short(model));
  }
});

test("the rest answers a different ban, and every map is used once", () => {
  const full = finishVeto([{ team: 1, action: "ban", map: "A" }], script(3), pool, worth); // A was team 1's best
  assert.equal(short(full), "1bA 2bB 1pC 2pG 1bF 2bD 0dE");
  assert.deepEqual(full.map((s) => s.map).sort(), pool);
});
