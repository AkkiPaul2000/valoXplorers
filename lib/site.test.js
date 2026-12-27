import assert from "node:assert/strict";
import { test } from "node:test";
import { span } from "./site.js";

test("a span of time in its two largest units", () => {
  const [MIN, HOUR, DAY] = [6e4, 36e5, 864e5];
  assert.equal(span(9 * HOUR + 47 * MIN + 59e3), "9h 47m");
  assert.equal(span(3 * DAY + 16 * HOUR + 5 * MIN), "3d 16h");
  assert.equal(span(7 * DAY), "1w");
  assert.equal(span(DAY + 5 * MIN), "1d");
  assert.equal(span(32 * MIN), "32m");
  assert.equal(span(59e3), null);
  assert.equal(span(-HOUR), null);
});
