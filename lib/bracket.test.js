import assert from "node:assert/strict";
import test from "node:test";
import { bracketGraph, eliminated, feedLabel, resolve, simulate, stageOf } from "./bracket.js";

// Champions 2026 playoffs as VLR showed them after the upper quarterfinals: 8-team double elimination.
const team = (name, score, winner) => ({ id: name, name, score, winner });
const tbd = () => ({ match: { teams: [team("", null, false), team("", null, false)] } });
const m = (id, a, b, sa = null, sb = null) => ({ id, teams: [team(a, sa, sa > sb), team(b, sb, sb > sa)] });
const playoffs = (overrides = {}) => {
  const get = (id, fallback) => overrides[id] ?? fallback;
  const blank = (id) => get(id, { id, teams: tbd().match.teams });
  return [
    {
      name: "Upper bracket",
      cols: [
        {
          label: "Upper Quarterfinals",
          matches: [m("uq1", "100T", "G2", 0, 2), m("uq2", "VIT", "NS", 2, 1), m("uq3", "NRG", "T1", 2, 0), m("uq4", "PRX", "LOUD", 0, 2)],
        },
        { label: "Upper Semifinals", matches: [get("us1", m("us1", "G2", "VIT")), get("us2", m("us2", "NRG", "LOUD"))] },
        { label: "Upper Final", matches: [blank("uf")] },
        { label: "Grand Final", matches: [blank("gf")] },
      ],
    },
    {
      name: "Lower bracket",
      cols: [
        { label: "Lower Round 1", matches: [get("lr1a", m("lr1a", "100T", "NS")), m("lr1b", "T1", "PRX")] },
        { label: "Lower Round 2", matches: [blank("lr2a"), blank("lr2b")] },
        { label: "Lower Round 3", matches: [blank("lr3")] },
        { label: "Lower Final", matches: [blank("lf")] },
      ],
    },
  ];
};
const names = (r) => r.teams.map((t) => t?.key ?? null);

test("bracket graph links standard double elimination", () => {
  const g = bracketGraph(playoffs());
  const feeds = (k) => g.nodes[k].feeds.map((f) => f && `${f.take}:${f.match}`);
  assert.deepEqual(feeds("us1"), ["W:uq1", "W:uq2"]);
  assert.deepEqual(feeds("lr1a"), ["L:uq1", "L:uq2"]);
  assert.deepEqual(feeds("lr2a"), ["W:lr1a", "L:us2"]); // losers cross over
  assert.deepEqual(feeds("lr3"), ["W:lr2a", "W:lr2b"]);
  assert.deepEqual(feeds("lf"), ["W:lr3", "L:uf"]);
  assert.deepEqual(feeds("gf"), ["W:uf", "W:lf"]);
  assert.equal(g.final, "gf");
  assert.deepEqual(
    g.sections.map((s) => s.cols.map((c) => c.keys.length)),
    [
      [4, 2, 1, 1],
      [2, 2, 1, 1],
    ],
  );
  assert.equal(feedLabel(g, g.nodes.us1.feeds[1]), "Winner of UQF #2");
});

test("picks propagate through both brackets", () => {
  const g = bracketGraph(playoffs());
  const r = resolve(g, (node, teams) => teams[0].key); // the top team always wins
  assert.deepEqual(names(r.uf), ["G2", "NRG"]);
  assert.deepEqual(names(r.lr2a), ["100T", "LOUD"]);
  assert.deepEqual(names(r.lr2b), ["T1", "VIT"]);
  assert.deepEqual(names(r.lf), ["100T", "NRG"]);
  assert.deepEqual(names(r.gf), ["G2", "100T"]);
  assert.equal(r.gf.winner, "G2");
  assert.equal(r.uq1.decided, true);
  assert.equal(r.us1.decided, false);
  // No picks: only what's played is filled in.
  assert.deepEqual(names(resolve(g).uf), [null, null]);
});

test("teams VLR already shows decide the drop-in order", () => {
  // The semis are played and VLR put Vitality (lost semi 1) into lower round 2 match 1: straight, not crossed.
  const g = bracketGraph(
    playoffs({
      us1: m("us1", "G2", "VIT", 2, 0),
      us2: m("us2", "NRG", "LOUD", 2, 1),
      lr2a: { id: "lr2a", teams: [team("VIT", null, false), team("", null, false)] },
    }),
  );
  const r = resolve(g, (node, teams) => teams[0].key);
  assert.deepEqual(names(r.lr2a), ["VIT", "100T"]);
  assert.deepEqual(names(r.lr2b), ["T1", "LOUD"]);
});

test("a bracket names its stage until it's the last one", () => {
  const stages = (current) => ({ stages: ["Playoffs", "Phase 1"].map((name) => ({ name, current: name === current })) });
  assert.equal(stageOf(stages("Phase 1")), "Phase 1");
  assert.equal(stageOf(stages("Playoffs")), null);
  assert.equal(stageOf({ stages: [] }), null);
});

test("title odds and eliminations", () => {
  const strength = { NRG: 6, G2: 5, VIT: 4, LOUD: 3, "100T": 2, T1: 1, NS: 0, PRX: 0 };
  const g = bracketGraph(playoffs({ lr1a: m("lr1a", "100T", "NS", 2, 0) }));
  const odds = simulate(g, (a, b) => (strength[a] > strength[b] ? 1 : 0), 50);
  assert.equal(odds.NRG.title, 1);
  assert.equal(odds.G2.final, 1); // loses the upper final to NRG, wins the lower final
  assert.deepEqual([...eliminated(g)], ["NS"]);
  const coin = simulate(g, () => 0.5, 2000);
  const total = Object.values(coin).reduce((s, t) => s + t.title, 0);
  assert.ok(Math.abs(total - 1) < 1e-9);
  assert.equal(coin.NS, undefined);
});
