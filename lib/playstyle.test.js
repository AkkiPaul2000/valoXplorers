import assert from "node:assert/strict";
import { test } from "node:test";
import { RADAR } from "./model.js";
import { playstyle } from "./playstyle.js";

// Impact, Entry, Damage, Support, Survival, Clutch: the order of RADAR.
const read = (...values) => playstyle(RADAR, values, "duelists");

test("the highest axis names the player, a clear weak side follows", () => {
  assert.deepEqual(read(53, 70, 47, 98, 13, 73), {
    name: "Playmaker",
    text: "Hands out more assists than 98% of duelists, but dies first more often than 87% of them.",
  });
  assert.equal(read(89, 82, 92, 78, 49, 64).text, "Deals more damage than 92% of duelists.");
});

test("nobody beats 100% of a group they're in, and Clutch never decides", () => {
  assert.match(read(100, 100, 93, 54, 8, 96).text, /than 99% of duelists/);
  assert.equal(read(60, 50, 50, 50, 70, 99).name, "Survivor");
});

test("all in the middle is an all-rounder, all below it is said plainly", () => {
  assert.equal(read(56, 51, 61, 54, 36, 0).name, "All-rounder");
  assert.match(read(40, 30, 20, 45, 5, 90).text, /below the middle .+ clutches aside/);
});
