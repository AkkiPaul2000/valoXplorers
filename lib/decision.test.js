import assert from "node:assert/strict";
import test from "node:test";
import { decide, gradeOf } from "./decision.js";
import { predict } from "./model.js";

const close = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const maps = ["Lotus", "Haven", "Split", "Ascent", "Sunset", "Abyss", "Summit"];
const games = (shares) => maps.flatMap((map, i) => [0, 1].map((d) => ({ date: i * 2 + d, map, rf: shares[i], ra: 13 })));
const past = Array.from({ length: 30 }, () => ({ rating: 1700, delta: 0 }));
const team = (name, rating, shares) => ({ name, tag: name, rating, lineup: [], games: games(shares), history: past, together: 12, idle: 6, region: "EMEA" });
const A = team("A", 1850, [15, 6, 11, 13, 9, 12, 10]);
const B = team("B", 1700, [8, 14, 11, 10, 13, 9, 12]);

test("a grade is the one of the number on the page", () => {
  assert.deepEqual(
    [0.25, 0.696, 0.694, 0.55].map((p) => gradeOf(p).key),
    ["strong", "strong", "lean", "tossup"],
  );
});

test("a decision reads the same whichever side the pick is on", () => {
  const h2h = (w1, w2) => ({ w1, w2, n: w1 + w2 });
  const ab = predict({ t1: A, t2: B, h2h: h2h(0, 2) });
  const ba = predict({ t1: B, t2: A, h2h: h2h(2, 0) });
  const d = decide(ab, { t1: A, t2: B });
  const e = decide(ba, { t1: B, t2: A });
  assert.deepEqual([d.team.tag, e.team.tag, d.side, e.side], ["A", "A", 1, 2]);
  close(d.p, e.p);
  close(d.p, Math.max(ab.p, 1 - ab.p));
  // Reasons push towards the pick, doubts away from it, and between them they account for the whole number.
  assert.ok(d.reasons.some((f) => f.key === "rating") && d.doubts.some((f) => f.key === "h2h"));
  assert.ok(d.reasons.every((f) => f.swing > 0) && d.doubts.every((f) => f.swing < 0));
  close(0.5 + [...d.reasons, ...d.doubts].reduce((s, f) => s + f.swing, 0), d.p, 0.03);
  close(d.tests[0].p, e.tests[0].p); // the ratings alone
  // Stress tests: worst veto < as it stands < best veto; losing map one hurts, winning it helps.
  const at = (label) => d.tests.find((t) => t.label.includes(label)).p;
  assert.ok(at("goes B's way") < d.p && at("goes A's way") > d.p);
  assert.ok(at("Team ratings alone") > d.p); // the lost meetings count against it
  assert.ok(d.nextMap.n === 1 && d.nextMap.lose < d.p && d.nextMap.win > d.p);
  // Behind 0-1, the pick is whoever leads now, and what comes next is seen from their side.
  const mid = (score, bo = 3) => decide(predict({ t1: A, t2: B, bo, score }), { t1: A, t2: B });
  const down = mid([0, 1], 5);
  assert.ok(down.nextMap.n === 2 && down.nextMap.win > down.p && down.nextMap.lose < down.p);
  assert.deepEqual([mid([1, 1]).nextMap, mid([1, 1]).tests.length, mid([1, 0]).tests.length], [null, 0, 2]); // the decider settles it
  // Near a coin flip, the scoreline shown is one the pick wins.
  const even = decide(predict({ t1: A, t2: { ...B, rating: 1849, games: A.games } }), { t1: A, t2: B });
  assert.ok(even.side === 1 ? even.likely[0] > even.likely[2] : even.likely[2] > even.likely[0]);
});

test("a call says so when there's little behind it", () => {
  const risks = (more) => decide(predict({ t1: A, t2: B }), { t1: A, t2: { ...B, ...more } }).risks.join(" ");
  assert.doesNotMatch(risks({}), /B /);
  assert.match(risks({ history: past.slice(0, 1) }), /B has 1 match on record/);
  assert.match(risks({ history: [], together: 0 }), /B has no matches on record/);
  assert.match(risks({ together: 1 }), /B changed its lineup: 1 match together/);
  assert.match(risks({ idle: 70 }), /B last played 10 weeks ago/);
  assert.match(risks({ region: "Pacific" }), /different regions/);
});
