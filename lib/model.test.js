import test from "node:test";
import assert from "node:assert/strict";
import {
  backtest,
  coreProb,
  fairProb,
  eloLogit,
  fitCore,
  mapProbFor,
  marketProb,
  momentum,
  playerEdge,
  predict,
  roleMatchups,
  scorePredictions,
  scoreRoles,
  radarProfile,
  seriesOdds,
  sigmoid,
  simulateVeto,
} from "./model.js";
import { walk } from "./whatif.js";

const close = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test("series math", () => {
  // q²(3 − 2q) averaged over a good and a bad day: q = 0.712 and 0.476 around 0.6.
  close(seriesOdds([0.6, 0.6, 0.6], 3).win, 0.6318);
  close(seriesOdds([mapProbFor(0.7, 1)], 1).win, 0.7);
  close(seriesOdds(Array(5).fill(0.5), 5).win, 0.5);
  const { scores } = seriesOdds([0.6, 0.4, 0.5], 3);
  close(
    Object.values(scores).reduce((a, b) => a + b, 0),
    1,
  );
  close(seriesOdds(Array(3).fill(mapProbFor(0.8, 3)), 3).win, 0.8);
  // Even teams sweep each other more often than independent maps (50%) would have it.
  const even = seriesOdds([0.5, 0.5, 0.5], 3).scores;
  close(even["2-0"] + even["0-2"], 0.53, 0.002);
  // Mid-series odds and the odds before map one tell the same story: won or lost, map one averages out.
  const qs = [0.6, 0.4, 0.5];
  const one = seriesOdds(qs.slice(0, 1), 1).win;
  const [up, down] = [seriesOdds(qs, 3, [1, 0]).win, seriesOdds(qs, 3, [0, 1]).win];
  close(one * up + (1 - one) * down, seriesOdds(qs, 3).win);
  assert.ok(up > 0.4 + 0.6 * 0.5); // a map up also says it may be their day
  close(seriesOdds(qs, 3, [1, 1]).scores["2-1"] + seriesOdds(qs, 3, [1, 1]).scores["1-2"], 1);
  assert.deepEqual(seriesOdds(qs, 3, [0, 2]), { win: 0, scores: { "0-2": 1 } });
  close(sigmoid(eloLogit(1900, 1800)), 0.64, 0.001); // standard Elo: +100 → 64%
  close(eloLogit(1600, 1500), 3 * eloLogit(1700, 1600)); // under 1600 a point counts triple
  close(marketProb([[1.81, 1.92]]), 0.5164);
  // Both sides add up to 1, and the favourite gets more than its share of the 1.11 the two prices add up to.
  close(fairProb([1.2, 3.6]) + fairProb([3.6, 1.2]), 1, 1e-9);
  assert.ok(fairProb([1.2, 3.6]) > 1 / 1.2 / (1 / 1.2 + 1 / 3.6) + 0.02);
  close(fairProb([1.9, 1.9]), 0.5, 1e-9);
  assert.equal(momentum([{ delta: 10 }, { delta: -4 }, { delta: 6 }], 3, 2), 2);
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
    kast: 70,
    adr: 140,
    kpr: 0.75,
    apr: 0.3,
    fkpr: 0.1,
    fkfd: 1,
    fdpr: 0.1,
    clp: 0.15,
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

  // A number VLR leaves blank says nothing: that player lands mid-pack and nobody else's score gets squeezed.
  const field = [0.8, 0.9, 1, 1.1, 1.2].map((rating) => make("A", "Sentinel", rating));
  const blank = { ...make("B", "Sentinel", null), kast: null, fdpr: null, clp: null };
  const z = scoreRoles([...field, blank]).map((p) => p.roleZ);
  assert.ok(Math.abs(z[5]) < 1e-9 && z[0] < -1.4 && z[4] > 1.4, z.join());
  assert.equal(radarProfile(blank, field).at(-1), null);
});

test("core fit recovers the parameters that made the data; the backtest grades unseen matches", () => {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const truth = { a: 0.5, lam: 0.45 };
  const rows = Array.from({ length: 6000 }, (_, i) => {
    const x = rand() * 8 - 4;
    const r2 = i % 2 === 0; // half the opponents are ranked
    return { date: i, x, gap: (x * 400) / Math.LN10, r1: true, r2, y: rand() < coreProb(x, truth, true, r2) ? 1 : 0 };
  });
  const core = fitCore(rows);
  const loss = (c) => scorePredictions(rows.map((r) => ({ p: coreProb(r.x, c, r.r1, r.r2), y: r.y }))).logLoss;
  assert.ok(loss(core) <= loss(truth) + 1e-5); // the best fit can't lose to the parameters that made the data
  close(core.a, 0.5, 0.04); // tolerances: 3 standard errors
  close(core.lam, 0.45, 0.13);
  // Swapping the sides flips the prediction, and two ranked teams never get the ranked edge.
  close(coreProb(0.7, truth, true, false) + coreProb(-0.7, truth, false, true), 1);
  close(coreProb(0, truth), 0.5);
  // A history without a single upset must still give a usable fit.
  assert.ok(Object.values(fitCore(rows.slice(0, 50).map((r) => ({ ...r, y: r.x > 0 ? 1 : 0 })))).every(Number.isFinite));
  const result = backtest(rows);
  assert.equal(result.train, 3000);
  assert.equal(result.model.n, 3000);
  assert.equal(result.calls.length, 3000);
  assert.ok(result.recent[0].date > result.recent.at(-1).date);
  assert.ok(result.model.logLoss < Math.LN2 && result.model.logLoss < result.elo.logLoss);
  assert.ok(result.gaps.at(-1).accuracy > result.gaps[0].accuracy);
  // Nothing after a match may touch its grade: rewriting the last results leaves every earlier prediction alone.
  const rewritten = backtest(rows.map((r) => (r.date >= 5000 ? { ...r, y: 1 - r.y } : r)));
  assert.deepEqual(
    rewritten.calls.slice(0, 1875).map(([p]) => p),
    result.calls.slice(0, 1875).map(([p]) => p),
  );
});

test("without both ratings the bookmakers decide alone", () => {
  const side = (rating) => ({ name: "A", rating, ranked: false, lineup: [], games: [] });
  const at = (rating) => predict({ t1: side(rating), t2: side(1700), odds: [[1.12, 5.6]], h2h: { w1: 0, w2: 3, n: 3 } });
  close(at(null).p, marketProb([[1.12, 5.6]]), 1e-3);
  assert.ok(at(1700).p < at(null).p - 0.05);
  close(walk(at(null).factors).p, at(null).p, 1e-3); // the chart on the match page ends on the same number
});

test("prediction is symmetric, honours the market and keeps map odds consistent", () => {
  const team = (name, rating) => ({ name, rating, lineup: [], games: [] });
  const core = { a: 0.9 };
  const ab = predict({ t1: team("A", 2000), t2: team("B", 1900), core, h2h: { w1: 2, w2: 1, n: 3 } });
  const ba = predict({ t1: team("B", 1900), t2: team("A", 2000), core, h2h: { w1: 1, w2: 2, n: 3 } });
  close(ab.p + ba.p, 1);
  assert.ok(ab.p > 0.6);

  const maps = ["Lotus", "Haven", "Split", "Ascent", "Sunset", "Abyss", "Summit"];
  const games = (shares) => maps.flatMap((map, i) => [0, 1].map((d) => ({ date: i * 2 + d, map, rf: shares[i], ra: 13 })));
  const withMaps = predict({
    t1: { ...team("A", 2000), games: games([15, 6, 11, 13, 9, 12, 10]) },
    t2: { ...team("B", 2000), games: games([8, 14, 11, 10, 13, 9, 12]) },
    odds: [[2.5, 1.55]],
  });
  assert.equal(withMaps.maps.length, 3);
  // Every map played equally often, so the edges settle the veto: B removes A's best map.
  assert.deepEqual(withMaps.steps[1], { team: 2, action: "ban", map: "Lotus" });
  assert.ok(withMaps.maps[0].edge > 0 && withMaps.maps[1].edge < 0); // each side picks a map it's better on
  assert.ok(withMaps.market < 0.45 && withMaps.p < withMaps.model);
  close(
    seriesOdds(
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
  // A guessed veto leaves the winner's odds alone; the same veto, once announced, moves them.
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
  assert.equal(predict({ t1: team("A", 1900), t2: team("B", 1900), odds: [[1.5, 2.6]] }).split, false); // 50% disagrees with nobody
});
