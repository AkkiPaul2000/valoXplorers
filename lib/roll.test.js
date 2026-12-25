import assert from "node:assert/strict";
import { test } from "node:test";
import { bracketGraph, simulate } from "./bracket.js";
import { rollBracket } from "./roll.js";

// Four teams, double elimination: the first semifinal is played, everything else is open.
const team = (id, score = null, winner = false) => ({ id, name: id, score, winner });
const match = (id, a = team(""), b = team("")) => ({ id, teams: [a, b] });
const graph = bracketGraph([
  {
    name: "Upper bracket",
    cols: [
      { label: "Upper Semifinals", matches: [match("s1", team("A", 2, true), team("B", 0)), match("s2", team("C"), team("D"))] },
      { label: "Upper Final", matches: [match("uf")] },
      { label: "Grand Final", matches: [match("gf")] },
    ],
  },
  {
    name: "Lower bracket",
    cols: [
      { label: "Lower Round 1", matches: [match("l1")] },
      { label: "Lower Final", matches: [match("lf")] },
    ],
  },
]);
const STRENGTH = { A: 4, B: 3, C: 2, D: 1 };
const byStrength = (a, b) => (STRENGTH[a] > STRENGTH[b] ? 1 : 0);

test("a roll plays only what's left, round by round, and knows who goes home where", () => {
  const roll = rollBracket(graph, byStrength);
  assert.deepEqual(roll.winners, { s2: "C", uf: "A", l1: "B", lf: "B", gf: "A" }); // not s1: that one is a result
  assert.deepEqual(roll.wave, { s2: 1, uf: 2, l1: 2, lf: 3, gf: 4 });
  assert.equal(roll.waves, 4);
  assert.deepEqual(roll.out, { D: "l1", C: "lf", B: "gf" }); // losing an upper-bracket match isn't going home
  assert.equal(roll.champion, "A");
});

test("over many rolls the champions follow the title odds", () => {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const prob = (a, b) => STRENGTH[a] / (STRENGTH[a] + STRENGTH[b]);
  const n = 4000;
  const wins = {};
  for (let i = 0; i < n; i += 1) {
    const { champion } = rollBracket(graph, prob, random);
    wins[champion] = (wins[champion] ?? 0) + 1;
  }
  for (const [key, { title }] of Object.entries(simulate(graph, prob))) assert.ok(Math.abs((wins[key] ?? 0) / n - title) < 0.03, key);
});

test("one match can have odds of its own: bookmakers price it, ratings do the rest", () => {
  const prob = (a, b, match) => (match === "s2" ? (a === "C" ? 0 : 1) : byStrength(a, b));
  assert.equal(rollBracket(graph, byStrength).winners.s2, "C");
  assert.equal(rollBracket(graph, prob).winners.s2, "D");
  assert.equal(simulate(graph, prob, 20).C?.title ?? 0, 0);
});

test("a bracket with unknown teams rolls to no champion", () => {
  const early = bracketGraph([
    {
      name: "Bracket",
      cols: [
        { label: "Semifinals", matches: [match("s1", team("A"), team("B")), match("s2")] },
        { label: "Final", matches: [match("f")] },
      ],
    },
  ]);
  assert.equal(rollBracket(early, byStrength).champion, null);
});
