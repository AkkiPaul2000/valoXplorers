import test from "node:test";
import assert from "node:assert/strict";
import { gather, likely, playHundred, verdict } from "./grade.js";

test("the likely range holds the rate and narrows with more matches", () => {
  const [lo, hi] = likely(0.76, 144);
  assert.ok(Math.abs(lo - 0.684) < 0.001 && Math.abs(hi - 0.823) < 0.001, `${lo} ${hi}`);
  const wide = likely(0.76, 10);
  assert.ok(wide[1] - wide[0] > 3 * (hi - lo));
  assert.ok(likely(1, 3)[0] < 0.5, "three from three proves little");
  assert.ok(likely(0, 3)[0] >= 0 && likely(1, 3)[1] <= 1.0001);
});

test("a bucket is only off when luck can't explain the miss", () => {
  assert.equal(verdict({ predicted: 0.84, actual: 0.76, n: 144 }), "too sure");
  assert.equal(verdict({ predicted: 0.84, actual: 0.76, n: 20 }), "in line");
  assert.equal(verdict({ predicted: 0.55, actual: 0.7, n: 400 }), "too cautious");
});

test("a hundred follows its rate and gathers without losing a match", () => {
  let i = 0;
  const right = playHundred(0.68, () => (i++ % 100) / 100);
  assert.equal(right.filter(Boolean).length, 68);
  assert.deepEqual(gather([false, true, false, true, true]), [3, 0, 4, 1, 2]);
  assert.equal(new Set(gather(playHundred(0.5))).size, 100);
});
