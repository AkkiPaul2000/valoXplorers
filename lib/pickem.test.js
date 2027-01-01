import assert from "node:assert/strict";
import { test } from "node:test";
import { grade, isUpset, keep, readPicks, readResults, shareText } from "./pickem.js";

const result = (id, winner) => ({ id, teams: ["A", "B"], winner });
const pick = (side, p) => ({ side, p, teams: ["A", "B"], event: "Cup" });

test("an upset call backs the side the model has losing", () => {
  assert.equal(isUpset(pick(2, 0.57)), true);
  assert.equal(isUpset(pick(1, 0.57)), false);
  assert.equal(isUpset(pick(1, 0.5)), false);
  assert.equal(isUpset(pick(2, null)), false);
});

test("you and the model are graded on the same finished matches, oldest first", () => {
  const results = [result("e", 2), result("d", 1), result("c", 2), result("b", 1), result("a", 1)];
  const g = grade({ a: pick(1, 0.7), b: pick(2, 0.6), c: pick(2, 0.8), e: pick(2, null), open: pick(1, 0.9) }, results, true);
  assert.deepEqual(
    g.calls.map((c) => [c.id, c.you, c.model]),
    [
      ["a", true, true],
      ["b", false, true],
      ["c", true, false],
      ["e", true, null],
    ],
  );
  assert.deepEqual([g.you, g.model, g.rated, g.streak, g.upsets, g.hits], [3, 2, 3, 2, 2, 1]);
  assert.equal(g.lead, 0);
  assert.equal(g.lead, g.hits - (g.upsets - g.hits)); // you only gain or lose ground where you disagree
  // Without the race, nothing says how the model did.
  const alone = grade({ a: pick(1, 0.7), c: pick(2, 0.8) }, results, false);
  assert.deepEqual([alone.calls.map((c) => c.model), alone.rated, alone.model, alone.you, alone.upsets, alone.hits], [[null, null], 0, 0, 2, 1, 1]);
  assert.doesNotMatch(shareText(alone, "x"), /model/);
});

test("a record starts empty, and one miss ends a streak", () => {
  const results = [result("b", 1), result("a", 1)];
  const empty = grade({}, results);
  assert.deepEqual([empty.calls.length, empty.streak, empty.lead], [0, 0, 0]);
  assert.equal(grade({ a: pick(1, 0.6), b: pick(2, 0.6) }, results).streak, 0);
  assert.equal(grade({ a: pick(1, 0.6), b: pick(1, 0.6) }, results).streak, 2);
});

test("a result stays in the record after it drops off the list", () => {
  const picks = { a: pick(1, 0.6), b: pick(2, 0.6) };
  const first = keep(picks, [result("b", 1), result("x", 1), result("a", 1)], []);
  assert.deepEqual(
    first.map((r) => r.id),
    ["b", "a"],
  );
  assert.deepEqual(keep(picks, [result("y", 2), result("b", 1)], first), first);
  assert.deepEqual(keep(picks, [], first), first);
});

test("damaged calls and results give what can be used of them", () => {
  for (const nothing of ["abc", 5, true, [], [null], { a: null, b: 5, c: { side: 3, teams: [] }, d: { side: 1 } }]) assert.deepEqual(readPicks(nothing), {});
  const picks = { a: pick(1, 0.6), b: pick(2, null) };
  assert.deepEqual(readPicks({ ...picks, c: null, d: { ...picks.a, teams: [{}, "B"] }, e: { ...picks.a, event: {} } }), picks);
  assert.deepEqual(readPicks({ a: { side: 1, teams: [null, "B"] } }), { a: { side: 1, teams: [null, "B"] } }, "a team without a tag");
  for (const nothing of [null, "abc", 5, {}]) assert.equal(readResults(nothing), null);
  assert.deepEqual(readResults([null, 5, { id: "x" }, result("a", 1), { ...result("b", 1), winner: 0 }, { ...result("c", 1), event: {} }]), [result("a", 1)]);
});

test("the shared text carries the record and the last ten matches as dots", () => {
  const ids = Array.from({ length: 12 }, (_, i) => `m${i}`);
  const picks = Object.fromEntries(ids.map((id, i) => [id, pick(i ? 1 : 2, i === 1 ? null : 0.4)]));
  const text = shareText(
    grade(
      picks,
      ids.map((id) => result(id, 1)),
      true,
    ),
    "https://x.test/pickem",
  );
  assert.equal(
    text,
    [
      "I'm 11–1 in the ValoXplorers Pick'em (the model is 0–11 on the same matches).",
      `${"🟢".repeat(9)}⚪ me, last 10`,
      `${"⚪".repeat(8)}➖⚪ the model`,
      "Think you can do better? https://x.test/pickem",
    ].join("\n"),
  );
});
