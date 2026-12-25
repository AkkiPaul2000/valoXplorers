import assert from "node:assert/strict";
import { test } from "node:test";
import * as vlr from "./vlr.js";

const [MIN, HOUR, DAY] = [60, 3600, 86400]; // seconds, like the limits
const NOW = Date.UTC(2026, 9, 16, 12);
const at = (seconds) => NOW + seconds * 1000;

test("VLR's countdowns", () => {
  assert.equal(vlr.etaMs("1w 2d"), 9 * DAY * 1000);
  assert.equal(vlr.etaMs("9h 47m"), (9 * HOUR + 47 * MIN) * 1000);
  assert.equal(vlr.etaMs("32m"), 32 * MIN * 1000);
  assert.equal(vlr.etaMs(""), Infinity); // no date yet
});

test("a match page is read more often as the match gets closer", () => {
  const limit = (state, starts) => vlr.matchLimit({ state, time: starts == null ? null : at(starts) }, NOW);
  assert.equal(limit("upcoming", 3 * DAY), HOUR);
  assert.equal(limit("upcoming", 5 * HOUR), 10 * MIN);
  assert.equal(limit("upcoming", 30 * MIN), 2 * MIN);
  assert.equal(limit("live", -40 * MIN), MIN);
  assert.equal(limit("upcoming", null), HOUR);
  assert.equal(vlr.matchLimit(null, NOW), HOUR);
});

test("only a match VLR calls final is kept as finished", () => {
  const limit = (state, starts) => vlr.matchLimit({ state, time: at(starts) }, NOW);
  assert.equal(limit("upcoming", -20 * MIN), MIN); // should have started
  assert.equal(limit("live", -5 * HOUR), MIN);
  assert.equal(limit("upcoming", -20 * DAY), HOUR); // postponed or abandoned
  assert.equal(limit("final", -60 * DAY), 30 * DAY);
  // Read two hours after the start: fine on the day, read once more after half a day, and that copy lasts.
  assert.ok(limit("final", -10 * HOUR) > 8 * HOUR);
  assert.ok(limit("final", -20 * HOUR) < 18 * HOUR);
  assert.ok(limit("final", -5 * DAY) > 5 * DAY - 13 * HOUR);
});

test("match lists and brackets follow their next match", () => {
  const list = (...rows) =>
    vlr.listLimit(
      rows.map(([status, eta]) => ({ status, eta })),
      MIN,
      5 * MIN,
    );
  assert.equal(list(["LIVE", ""], ["Upcoming", "2h 5m"]), MIN);
  assert.equal(list(["Upcoming", "20m"], ["Upcoming", "2h 5m"]), 2 * MIN);
  assert.equal(list(["Upcoming", "9h 47m"], ["TBD", ""]), 5 * MIN);
  assert.equal(vlr.listLimit([{ status: "Completed", eta: "3h 2m" }], 5 * MIN, HOUR), HOUR); // there the eta counts up
  const event = (starts, winner) =>
    vlr.eventLimit({ brackets: [{ cols: [{ matches: [{ time: starts && at(starts), teams: [{ winner }, { winner: false }] }] }] }] }, NOW);
  assert.equal(event(-HOUR, false), 10 * MIN);
  assert.equal(event(-HOUR, true), HOUR);
  assert.equal(event(4 * DAY, false), HOUR);
  assert.equal(event(null, false), HOUR);
});

test("a team is read again once it has played", () => {
  const team = { id: "1", name: "Team Vitality", rating: 2052, histories: [[{ matchId: "10" }]] };
  const played = (id) => [{ id, teams: [{ name: "Team Vitality" }, { name: "LOUD" }] }];
  assert.equal(vlr.teamLimit(team, [{ id: "1", rating: 2052 }], played("11")), DAY); // ranked: the rating decides
  assert.equal(vlr.teamLimit(team, [{ id: "1", rating: 2061 }], []), HOUR);
  assert.equal(vlr.teamLimit(team, [{ id: "2", rating: 2000 }], played("10")), DAY); // unranked: the latest results do
  assert.equal(vlr.teamLimit(team, [{ id: "2", rating: 2000 }], played("11")), HOUR);
  assert.equal(vlr.teamLimit(null, [], []), HOUR);
  assert.equal(vlr.seriesLimit(team, [{ id: "10" }], played("10")), DAY);
  assert.equal(vlr.seriesLimit(team, [{ id: "10" }], played("11")), HOUR / 2);
});

// The promise to VLR: two requests at a time, half a second between starts, whichever copy of the module asks (Next makes
// two), also when the server is too busy to run its timers on time, and for retries.
test("never more than two requests at once or two starts a second", async (t) => {
  const copy = await import("./vlr.js?second");
  const starts = [];
  let [now, most, failed] = [0, 0, false];
  t.mock.method(globalThis, "fetch", async (url) => {
    starts.push(performance.now());
    most = Math.max(most, (now += 1));
    await new Promise((resolve) => setTimeout(resolve, 1200)); // long enough for a third to overlap
    now -= 1;
    const status = url.endsWith("/3") && !failed ? 503 : 404;
    failed ||= status === 503;
    return new Response("", { status });
  });
  const all = Promise.all([1, 2, 3, 4].map((id) => (id % 2 ? vlr : copy).getTeam(String(id))));
  setTimeout(() => {
    for (const end = performance.now() + 1100; performance.now() < end;);
  }, 100);
  await all;
  assert.equal(starts.length, 5); // four pages and one retry
  assert.equal(most, 2);
  const gaps = starts.slice(1).map((s, i) => s - starts[i]);
  assert.ok(Math.min(...gaps) >= 495, `starts ${gaps.map(Math.round)} ms apart`);
});
