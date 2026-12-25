import assert from "node:assert/strict";
import { test } from "node:test";
import { settle } from "./journal.js";

const bet = (match, side, odds, stake) => ({ match, side, odds, stake });

test("a winner pays stake × (odds − 1), a loser costs the stake, an open bet counts for nothing", () => {
  const j = settle([bet("a", 0, 2.5, 20), bet("b", 1, 1.8, 50), bet("c", 0, 3, 100)], { a: 0, b: 0 });
  assert.deepEqual(
    j.rows.map((b) => [b.won, b.pl]),
    [
      [true, 30],
      [false, -50],
      [null, 0],
    ],
  );
  assert.deepEqual([j.settled, j.won, j.pl], [2, 1, -20]);
  assert.ok(Math.abs(j.roi - -20 / 70) < 1e-12);
});

test("nothing settled means no profit and no return, not zero percent", () => {
  assert.deepEqual([settle([bet("a", 0, 2, 10)], {}).roi, settle([], {}).roi], [null, null]);
});
