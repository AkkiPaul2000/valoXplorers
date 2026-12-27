import test from "node:test";
import assert from "node:assert/strict";
import {
  eloProb,
  mapNow,
  mapProbFor,
  momentum,
  playerEdge,
  predict,
  roleMatchups,
  scoreRoles,
  radarProfile,
  seriesChance,
  sigmoid,
  simulateVeto,
} from "./model.js";

const close = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test("series math", () => {
  // q²(3 − 2q) averaged over a good and a bad day: q = 0.712 and 0.476 around 0.6.
  close(seriesChance([0.6, 0.6, 0.6], 3).win, 0.6318);
  close(seriesChance([mapProbFor(0.7, 1)], 1).win, 0.7);
  close(seriesChance(Array(5).fill(0.5), 5).win, 0.5);
  const { scores } = seriesChance([0.6, 0.4, 0.5], 3);
  close(
    Object.values(scores).reduce((a, b) => a + b, 0),
    1,
  );
  close(seriesChance(Array(3).fill(mapProbFor(0.8, 3)), 3).win, 0.8);
  // Even teams sweep each other more often than independent maps (50%) would have it.
  const even = seriesChance([0.5, 0.5, 0.5], 3).scores;
  close(even["2-0"] + even["0-2"], 0.53, 0.002);
  // The chance mid-series and the one before map one tell the same story: won or lost, map one averages out.
  const qs = [0.6, 0.4, 0.5];
  const one = seriesChance(qs.slice(0, 1), 1).win;
  const [up, down] = [seriesChance(qs, 3, [1, 0]).win, seriesChance(qs, 3, [0, 1]).win];
  close(one * up + (1 - one) * down, seriesChance(qs, 3).win);
  assert.ok(up > 0.4 + 0.6 * 0.5); // a map up also says it may be their day
  close(seriesChance(qs, 3, [1, 1]).scores["2-1"] + seriesChance(qs, 3, [1, 1]).scores["1-2"], 1);
  assert.deepEqual(seriesChance(qs, 3, [0, 2]), { win: 0, scores: { "0-2": 1 } });
  close(eloProb(1900, 1800), 0.64, 0.001); // standard Elo: +100 → 64%
  assert.equal(momentum([{ delta: 10 }, { delta: -4 }, { delta: 6 }], 3, 2), 2);
});

test("the rounds on the current map move its chance, from where it stood to won or lost", () => {
  for (const q of [0.2, 0.5, 0.8]) {
    close(mapNow(q, [0, 0]), q);
    close(mapNow(q, [7, 5]) + mapNow(1 - q, [5, 7]), 1); // the same from the other side
    assert.ok(mapNow(q, [8, 4]) > mapNow(q, [7, 5]) && mapNow(q, [4, 8]) < q);
    assert.deepEqual([mapNow(q, [13, 11]), mapNow(q, [12, 14])], [1, 0]);
  }
  close(mapNow(0.5, [12, 12]), 0.5);
  close(mapNow(0.5, [13, 12]), 0.75); // two clear: from here it takes one of the next two rounds, or another tie
  close(mapNow(0.5, [14, 13]), 0.75);
  assert.ok(mapNow(0.8, [12, 12]) > 0.5 && mapNow(0.8, [12, 12]) < 0.8); // overtime is short
});

test("a side bans the map worth least to it and picks the one worth most", () => {
  const edges = { A: 1, B: 0.5, C: 0.2, D: 0, E: -0.2, F: -0.5, G: -1 };
  const worth = (m, team) => (team === 1 ? edges[m] : -edges[m]);
  const steps = simulateVeto(Object.keys(edges), worth, 3);
  assert.deepEqual(
    steps.map((s) => `${s.team}${s.action[0]}${s.map}`),
    ["1bG", "2bA", "1pB", "2pF", "1bE", "2bC", "0dD"],
  );
  assert.equal(simulateVeto(Object.keys(edges), worth, 1).at(-1).action, "decider");
});

test("roles pair like for like and the stronger lineup gets the edge", () => {
  const agents = { Duelist: "jett", Initiator: "sova", Controller: "omen", Sentinel: "killjoy" };
  const make = (team, role, rating) => ({
    team,
    agents: [{ agent: agents[role], pct: 100 }],
    rating,
    kas: 0.7,
    adr: 140,
    kpr: 0.75,
    apr: 0.3,
    fkpr: 0.1,
    dpr: 0.65,
  });
  const roles = ["Duelist", "Initiator", "Initiator", "Controller", "Sentinel"];
  const scored = scoreRoles([...roles.map((r) => make("A", r, 1.15)), ...roles.map((r) => make("B", r, 0.95))]);
  const pairs = roleMatchups(
    scored.filter((p) => p.team === "A"),
    scored.filter((p) => p.team === "B"),
  );
  assert.deepEqual(
    pairs.map((p) => p.role),
    ["Duelist", "Initiator", "Initiator", "Controller", "Sentinel"],
  );
  assert.ok(playerEdge(pairs) > 1);
  const [impact] = radarProfile(
    scored[0],
    scored.filter((p) => p.role === "Duelist"),
  );
  assert.equal(impact, 75); // A's duelist out-rates B's: beats one peer, ties itself

  // A number that's missing says nothing: that player lands mid-pack and nobody else's score gets squeezed.
  const field = [0.8, 0.9, 1, 1.1, 1.2].map((rating) => make("A", "Sentinel", rating));
  const blank = { ...make("B", "Sentinel", null), kas: null, dpr: null };
  const z = scoreRoles([...field, blank]).map((p) => p.roleZ);
  assert.ok(Math.abs(z[5]) < 1e-9 && z[0] < -1.4 && z[4] > 1.4, z.join());
  assert.equal(radarProfile(blank, field).at(-1), null);
});

test("without a rating for both, only what's known about the two counts", () => {
  const side = (rating) => ({ name: "A", rating, lineup: [], games: [] });
  const at = (rating, h2h) => predict({ t1: side(rating), t2: side(1700), h2h });
  assert.deepEqual([at(null).p, at(null).checks.rating], [0.5, false]);
  assert.ok(at(null, { w1: 0, w2: 3, n: 3 }).p < 0.5);
  assert.ok(at(1800).p > 0.6 && at(1800).checks.rating);
});

test("prediction is symmetric and keeps the map chances consistent", () => {
  const team = (name, rating) => ({ name, rating, lineup: [], games: [] });
  const ab = predict({ t1: team("A", 2000), t2: team("B", 1900), h2h: { w1: 2, w2: 1, n: 3 } });
  const ba = predict({ t1: team("B", 1900), t2: team("A", 2000), h2h: { w1: 1, w2: 2, n: 3 } });
  close(ab.p + ba.p, 1);
  assert.ok(ab.p > 0.6);

  const maps = ["Lotus", "Haven", "Split", "Ascent", "Sunset", "Abyss", "Summit"];
  const games = (shares) => maps.flatMap((map, i) => [0, 1].map((d) => ({ date: i * 2 + d, map, rf: shares[i], ra: 13 })));
  const withMaps = predict({
    t1: { ...team("A", 2000), games: games([15, 6, 11, 13, 9, 12, 10]) },
    t2: { ...team("B", 2000), games: games([8, 14, 11, 10, 13, 9, 12]) },
  });
  assert.equal(withMaps.maps.length, 3);
  // Every map played equally often, so the edges settle the veto: B removes A's best map.
  assert.deepEqual(withMaps.steps[1], { team: 2, action: "ban", map: "Lotus" });
  assert.ok(withMaps.maps[0].edge > 0 && withMaps.maps[1].edge < 0); // each side picks a map it's better on
  close(
    seriesChance(
      withMaps.maps.map((m) => m.p),
      3,
    ).win,
    withMaps.p,
  );
  close(
    withMaps.factors.reduce((s, f) => s + f.swing, 0.5),
    withMaps.p,
  );
  close(sigmoid(withMaps.base + withMaps.maps[0].edge), withMaps.maps[0].p); // what the veto lab recomputes
  // A guessed veto leaves the win chance alone; the same veto, once announced, moves them.
  assert.equal(withMaps.factors.find((f) => f.key === "maps").swing, 0);
  const announced = predict({
    t1: { ...team("A", 2000), games: games([15, 6, 11, 13, 9, 12, 10]) },
    t2: { ...team("B", 2000), games: games([8, 14, 11, 10, 13, 9, 12]) },
    veto: withMaps.steps,
  });
  assert.notEqual(announced.factors.find((f) => f.key === "maps").swing, 0);
  // Teams pick what they play: a map played more often beats one won more often.
  const often = [...games([13, 13, 13, 13, 13, 13, 13]), ...Array(6).fill({ date: 9, map: "Abyss", rf: 9, ra: 13 })];
  assert.equal(
    predict({ t1: { ...team("A", 2000), games: often }, t2: { ...team("B", 2000), games: games(Array(7).fill(12)) } }).steps.find(
      (x) => x.team === 1 && x.action === "pick",
    ).map,
    "Abyss",
  );

  // Level at 1–1 with the veto still a guess: the guessed decider moves nothing, whichever side is listed first.
  const [x, y] = [
    [15, 6, 11, 13, 9, 12, 10],
    [8, 14, 11, 10, 13, 9, 12],
  ].map((shares, i) => ({ ...team("AB"[i], 2000), games: games(shares) }));
  close(predict({ t1: x, t2: y, score: [1, 1] }).p, 0.5);
  close(predict({ t1: x, t2: y, score: [1, 0] }).p + predict({ t1: y, t2: x, score: [0, 1] }).p, 1);
  // Rounds count too, on the map being played: a lead helps, more so later in the map.
  const on = (rounds) => predict({ t1: x, t2: y, score: [1, 1], rounds }).p;
  close(on([0, 0]), 0.5);
  assert.ok(on([3, 1]) > 0.5 && on([11, 9]) > on([3, 1]));
});
