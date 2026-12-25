import assert from "node:assert/strict";
import test from "node:test";
import { callsLike, decide, gradeOf, gradeRecord } from "./decision.js";
import { isRanked, predict } from "./model.js";

const close = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const maps = ["Lotus", "Haven", "Split", "Ascent", "Sunset", "Abyss", "Summit"];
const games = (shares) => maps.flatMap((map, i) => [0, 1].map((d) => ({ date: i * 2 + d, map, rf: shares[i], ra: 13 })));
const team = (name, rating, shares) => ({ name, tag: name, rating, lineup: [], games: games(shares) });
const A = team("A", 2050, [15, 6, 11, 13, 9, 12, 10]);
const B = team("B", 1700, [8, 14, 11, 10, 13, 9, 12]);

test("a call is judged by past calls like it", () => {
  // Favourites count from either side: 0.3 for team 1 is a 0.7 favourite for team 2.
  const calls = [
    [0.7, 1, true],
    [0.3, 0, true],
    [0.72, 0, true],
    [0.55, 1, true],
    [0.9, 1, true],
    [0.7, 0, false],
  ];
  // Too few calls within 5 points to say anything, so every strong call between ranked teams counts.
  assert.deepEqual([callsLike(calls, 0.3).n, callsLike(calls, 0.3).won], [4, 3]);
  const many = Array.from({ length: 60 }, (_, i) => [0.66, i % 2, true]);
  assert.equal(callsLike([...many, [0.6, 1, true]], 0.66).n, 60); // enough of them: only calls about as firm
  assert.equal(callsLike(calls, 0.7, false).n, 1); // ranked v unranked is judged against its own kind
  assert.equal(callsLike([], 0.6).rate, null);
  assert.equal(gradeOf(0.25).key, "strong");
  assert.equal(gradeOf(0.55).key, "tossup");
  assert.deepEqual(
    gradeRecord(calls).map((g) => [g.key, g.n, g.won]),
    [
      ["strong", 5, 3],
      ["lean", 0, 0],
      ["tossup", 1, 1],
    ],
  );
});

test("a decision reads the same whichever side the pick is on", () => {
  const h2h = (w1, w2) => ({ w1, w2, n: w1 + w2 });
  const ab = predict({ t1: A, t2: B, h2h: h2h(0, 2), odds: [[2.1, 1.75]] });
  const ba = predict({ t1: B, t2: A, h2h: h2h(2, 0), odds: [[1.75, 2.1]] });
  const books = [{ book: "ggbet", odds: [2.1, 1.75] }];
  const d = decide(ab, { t1: A, t2: B, books });
  const e = decide(ba, { t1: B, t2: A, books: [{ book: "ggbet", odds: [1.75, 2.1] }] });
  assert.equal(d.team.tag, "A");
  assert.equal(e.team.tag, "A");
  close(d.p, Math.max(ab.p, 1 - ab.p));
  // Reasons push towards the pick, doubts away from it, and between them they account for the whole number.
  assert.ok(d.reasons.some((f) => f.key === "rating") && d.doubts.some((f) => f.key === "h2h") && d.doubts.some((f) => f.key === "market"));
  assert.ok(d.reasons.every((f) => f.swing > 0) && d.doubts.every((f) => f.swing < 0));
  close(0.5 + [...d.reasons, ...d.doubts].reduce((s, f) => s + f.swing, 0), d.p, 0.03);
  // Stress tests: worst veto < as it stands < best veto; losing map one hurts, winning it helps.
  const at = (label) => d.tests.find((t) => t.label.includes(label)).p;
  assert.ok(at("goes B's way") < d.p && at("goes A's way") > d.p);
  assert.ok(at("Bookmakers alone") < 0.5 && at("Ignoring") > d.p);
  assert.equal(d.holds, d.tests.filter((t) => t.p >= 0.5).length);
  assert.ok(d.nextMap.n === 1 && d.nextMap.lose < d.p && d.nextMap.win > d.p);
  assert.ok(d.risks.some((r) => /different winners/.test(r)));
  assert.equal(d.price.best.odds, 2.1);
  close(d.price.ev, d.p * 2.1 - 1);
  // The record is of odds from before the match: once a map is won, there's nothing like it to compare with.
  const calls = Array.from({ length: 60 }, () => [d.p, 1, true]);
  const mid = (score, bo = 3) => decide(predict({ t1: A, t2: B, bo, score }), { t1: A, t2: B, calls });
  assert.deepEqual([decide(ab, { t1: A, t2: B, calls }).like.n, mid([1, 0]).like.n, mid([1, 0]).tests.length], [60, 0, 0]);
  // Behind 0-1, the pick is whoever leads now, and what comes next is seen from their side.
  const down = mid([0, 1], 5);
  assert.ok(down.nextMap.n === 2 && down.nextMap.win > down.p && down.nextMap.lose < down.p);
  assert.equal(mid([1, 1]).nextMap, null); // the decider settles it
});

test("a call says so when there's little behind it", () => {
  const nobody = { ...team("N", null, [11, 11, 11, 11, 11, 11, 11]), rank: null };
  const calls = Array.from({ length: 60 }, () => [0.52, 1, true]);
  const d = decide(predict({ t1: A, t2: nobody }), { t1: A, t2: nobody, calls });
  assert.ok(d.like.n === 0 && /hasn't rated N/.test(d.risks[0]));
  // A team VLR gives no rank counts as top 10 from 1800 up, and the call says which way that went.
  const risk = (rating) => decide(predict({ t1: A, t2: B }), { t1: A, t2: { ...B, rating, rank: null } }).risks.find((r) => /doesn't rank B/.test(r));
  assert.ok(/counts it as a top-10/.test(risk(1800)) && /holds the missing rank against it/.test(risk(1799)));
  assert.deepEqual(
    [
      [10, 1500],
      [11, 1800],
      [11, 1799],
      [null, 1800],
      [null, null],
    ].map(([rank, rating]) => isRanked({ rank, rating })),
    [true, true, false, true, false],
  );
  // With no Elo at all on VLR it goes by the last one seen, and a lineup whose Elo VLR has just started over gets a warning.
  const risks = (more) => decide(predict({ t1: A, t2: B }), { t1: A, t2: { ...B, ...more } }).risks.join(" ");
  assert.match(risks({ rating: 1767, rank: null, seen: 1 }), /page for B shows no Elo right now; the model goes by the last one seen \(1767\) and holds/);
  assert.match(
    risks({ rating: 1774, rank: 10, seen: true }),
    /page for B shows no Elo right now; the model goes by the last one seen \(1774\) and counts it as a top-10 team\./,
  );
  const day = 864e5;
  const series = (n, rating, from) => Array.from({ length: n }, (_, i) => ({ date: (from + i) * day, rating, delta: 0 }));
  const over = (n, gap, old) => risks({ rating: 1646, history: series(n, 1646, 1000), histories: [series(n, 1646, 1000), series(80, old, 1000 - gap - 80)] });
  assert.match(over(4, 54, 2080), /B has a new lineup, so VLR started its Elo over \(2080 before, 1646 now\).* won 67% of the time/);
  // How such calls did is about ratings-only picks against that team before a match: not for a pick on it, nor with prices or a score.
  const fresh = { ...B, rating: 1646, history: series(4, 1646, 1000), histories: [series(4, 1646, 1000), series(80, 2080, 900)] };
  for (const pr of [
    predict({ t1: A, t2: fresh, odds: [[1.4, 2.9]] }),
    predict({ t1: { ...A, rating: 1500 }, t2: fresh }),
    predict({ bo: 3, t1: A, t2: fresh, score: [1, 0] }),
  ])
    assert.match(decide(pr, { t1: A, t2: fresh }).risks.join(" "), /says little about it yet\.(?! Favourites)/);
  assert.match(risks({ rating: 1513, history: [], histories: [[], series(49, 1979, Date.now() / day - 90)] }), /1979 before, 1513 now/); // placement matches only
  for (const none of [
    over(15, 54, 2080),
    over(4, 201, 2080),
    over(4, 54, 1745),
    risks({}),
    risks({ rating: null, rank: null, history: series(3, 0, 1000), histories: [series(80, 2080, 900)] }),
  ])
    assert.doesNotMatch(none, /started/);
  // Near a coin flip, the scoreline shown is one the pick wins; the grade is the one of the number on the page.
  const even = predict({ t1: A, t2: { ...B, rating: 2049, games: A.games } });
  const e = decide(even, { t1: A, t2: B });
  assert.ok(e.side === 1 ? e.likely[0] > e.likely[2] : e.likely[2] > e.likely[0]);
  assert.deepEqual([gradeOf(0.696).key, gradeOf(0.694).key], ["strong", "lean"]);
});
