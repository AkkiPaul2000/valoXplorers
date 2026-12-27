import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { test } from "node:test";

// A stand-in for GRID with a schedule and results of our own. Its address has to be known before the file is loaded.
const HOUR = 36e5;
const now = Date.now();
const asked = [];
let schedule = [];
let states = {};
let errors = {}; // by match: an HTTP status, or in GRID's words, which it sends with a 200
const server = createServer(async (req, res) => {
  let body = "";
  for await (const part of req) body += part;
  const { query, variables } = JSON.parse(body);
  asked.push(query.includes("allSeries") ? "schedule" : variables.id);
  const field = variables.id ? "seriesState" : "allSeries";
  if (errors[variables.id] > 0) return res.writeHead(errors[variables.id]).end();
  const errorType = req.headers["x-api-key"] === "test" ? errors[variables.id] : "UNAUTHENTICATED";
  if (errorType) {
    const [type, detail] = errorType.split(" ");
    const extensions = { errorType: type, errorDetail: detail };
    return res.end(JSON.stringify({ errors: [{ message: "No", extensions }], data: { [field]: null } }));
  }
  if (variables.id) return res.end(JSON.stringify({ data: { seriesState: states[variables.id] ?? null } }));
  // Three to a page
  const all = schedule.filter((s) => s.startTimeScheduled >= variables.filter.startTimeScheduled.gte);
  const end = Number(variables.after ?? 0) + 3;
  const pageInfo = { hasNextPage: end < all.length, endCursor: String(end) };
  res.end(JSON.stringify({ data: { allSeries: { edges: all.slice(end - 3, end).map((node) => ({ node })), pageInfo } } }));
}).listen(0, "127.0.0.1");
await new Promise((done) => server.once("listening", done));
server.unref();
process.chdir(mkdtempSync(`${tmpdir()}/grid-`));
Object.assign(process.env, { GRID_URL: `http://127.0.0.1:${server.address().port}`, GRID_API_KEY: "test" });
const { place, refresh, trim } = await import("./grid.js");

// A round in which a1 opens and b1 dies, whoever wins it. In the third, b1 has an assist.
const round = (n, attacker, winner) => ({
  type: "round",
  sequenceNumber: n,
  finished: true,
  teams: ["b", "a"].map((id) => ({
    id,
    side: id === attacker ? "attacker" : "defender",
    won: id === winner,
    players: [{ id: `${id}1`, kills: id === "a" ? 1 : 0, deaths: id === "b" ? 1 : 0, killAssistsGiven: id === "b" && n === 3 ? 1 : 0, firstKill: id === "a" }],
  })),
});
const state = (more) => ({
  valid: true,
  started: true,
  finished: false,
  teams: [
    { id: "b", score: 0, won: false },
    { id: "a", score: 1, won: false },
  ],
  draftActions: [
    { type: "pick", sequenceNumber: "2", drafter: { id: "b" }, draftable: { name: "split" } },
    { type: "pick", sequenceNumber: "3", drafter: { id: "a" }, draftable: { name: "attacker" } }, // the side to start on
    { type: "ban", sequenceNumber: "1", drafter: { id: "a" }, draftable: { name: "bind" } },
    { type: "pick", sequenceNumber: "10", drafter: { id: "" }, draftable: { name: "haven" } },
  ],
  games: [
    {
      sequenceNumber: 1,
      started: true,
      finished: true,
      map: { name: "split" },
      teams: ["b", "a"].map((id) => ({
        id,
        score: id === "a" ? 2 : 1,
        players: [{ id: `${id}1`, name: `${id}1`, kills: 3, deaths: 1, killAssistsGiven: 0, character: { name: "KAY/O" }, headshots: 1, damageDealt: 400 }],
      })),
      segments: [round(2, "a", "b"), round(1, "a", "a"), round(3, "b", "a")],
    },
    { sequenceNumber: 2, started: false, finished: false, map: { name: "haven" }, teams: [], segments: [] },
  ],
  ...more,
});

test("a match is trimmed to what the site needs, in the order of the two teams", () => {
  const s = trim(state(), ["a", "b"]);
  assert.deepEqual([s.final, s.score, s.winner], [false, [1, 0], null]);
  assert.deepEqual(
    s.veto.map((v) => `${v.team} ${v.action} ${v.map}`),
    ["1 ban Bind", "2 pick Split", "0 decider Haven"],
  );
  assert.equal(s.games.length, 1);
  assert.deepEqual([s.games[0].score, s.games[0].rounds], [[2, 1], "Aba"]); // a attacking, b defending, a defending
  const [a1, b1] = s.games[0].players;
  assert.deepEqual([a1.side, a1.agent, a1.dmg, a1.fk, a1.kas, b1.side, b1.fk, b1.kas], [0, "kayo", 400, 3, 3, 1, 0, 1]);
  assert.equal(trim(state(), ["b", "a"]).games[0].rounds, "Bab"); // the same rounds with the teams the other way round
  // A sixth without an agent isn't playing.
  const six = state();
  const [b1of] = six.games[0].teams[0].players;
  six.games[0].teams[0].players = [1, 2, 3, 4, 5, 6].map((n) => ({ ...b1of, id: `b${n}`, character: n < 6 ? { name: "Jett" } : null }));
  assert.equal(trim(six, ["a", "b"]).games[0].players.length, 6); // five and a1
  // One that GRID calls inaccurate counts if its maps add up to its score.
  const over = (score) =>
    state({
      finished: true,
      valid: false,
      teams: [
        { id: "a", score, won: true },
        { id: "b", score: 0, won: false },
      ],
    });
  assert.deepEqual([trim(over(2), ["a", "b"]), trim(over(1), ["a", "b"]).unsure, trim(state({ valid: false }), ["a", "b"])], [null, true, null]);
  assert.equal(trim({ ...state(), started: false }, ["a", "b"]), null);
  assert.equal(trim(null, ["a", "b"]), null);
});

test("a match's place: the tournament under its league, then what stage and round add to its name", () => {
  const e = (name, parent, more) => ({ id: name, name, logoUrl: "https://x.test/generic.png", parent, ...more });
  const league = e("VALORANT Masters", null, { logoUrl: "https://x.test/masters.png" });
  const cup = e("VALORANT Masters - Masters Oslo", league, { startDate: "2026-02-01", endDate: "2026-02-20", prizePool: { amount: "1000000" } });
  const swiss = e("VALORANT Masters - Masters Oslo (Swiss)", cup);
  const names = (tournament) => place(tournament).map((x) => x.name);
  const [root, stage, round] = place(e("VALORANT Masters - Masters Oslo (Swiss: Round 1)", swiss));
  assert.deepEqual([root.name, stage.name, round.name], ["Masters Oslo", "Swiss", "Round 1"]);
  assert.deepEqual([root.parent, stage.parent, round.parent], [null, root.id, stage.id]);
  assert.deepEqual([root.logo, root.start, root.prize, stage.logo], ["https://x.test/masters.png", "2026-02-01", 1000000, null]);
  assert.deepEqual(names(e("VALORANT Masters - Masters Oslo (Swiss: Swiss)", swiss)), ["Masters Oslo", "Swiss", ""]); // the same thing twice
  assert.deepEqual(names(e("VCT EMEA - Stage 2 2026", e("VCT EMEA"), { startDate: "2026-07-01" })), ["VCT EMEA Stage 2 2026"]);
  assert.deepEqual(names(e("A cup without a league")), ["A cup without a league"]);
});

test("the first fill gets everything, after that only what can still change", async () => {
  const node = (id, start, bo = 3, teams = ["a", "b"]) => ({
    id,
    startTimeScheduled: new Date(start).toISOString(),
    format: { nameShortened: `Bo${bo}` },
    streams: [],
    teams: teams.map((t) => ({ baseInfo: { id: t, name: t, nameShortened: "", logoUrl: "https://x.test/generic.png" } })),
    tournament: { id: "2", name: "Playoffs", parent: { id: "1", name: "Cup", parent: null } },
  });
  const over = {
    finished: true,
    teams: [
      { id: "a", score: 2, won: true },
      { id: "b", score: 1, won: false },
    ],
  };
  schedule = [node("next", now + 5 * HOUR, 5), node("live", now - HOUR), node("gone", now - 20 * HOUR), node("old", now - 700 * 24 * HOUR)];
  states = { live: state(), gone: state(over), old: state(over) };
  const store = globalThis.gridStore;
  const run = async () => {
    asked.length = 0;
    await refresh();
    return asked.toSorted();
  };
  assert.deepEqual(await run(), ["gone", "live", "old", "schedule", "schedule"]); // two pages
  assert.deepEqual([store.series.next.bo, store.series.old.bo], [5, 3]);
  assert.ok(store.series.live.next - Date.now() < 60000); // so the look a minute from now finds it due
  assert.deepEqual([store.series.old.state.winner, store.series.next.state, store.events[2].parent, store.teams.a.logo], [0, undefined, "1", null]);
  assert.equal(JSON.parse(readFileSync(".cache/grid.json", "utf8")).series.old.state.games[0].rounds, "Aba");

  assert.deepEqual(await run(), []); // nothing is due yet, so nothing is asked and the pages keep what they worked out
  const { version } = store;
  store.series.live.next = 0; // a minute later
  assert.deepEqual(await run(), ["live"]);
  assert.ok(store.version > version);

  // Later: the finished one is looked at again, the old one is settled, and one that GRID took off the schedule goes. When GRID
  // turns the teams round, scores still belong to the right ones.
  store.listed -= HOUR;
  store.series.gone.next = 0;
  schedule = [node("next", now + 5 * HOUR, 5), node("gone", now - 20 * HOUR, 3, ["b", "a"])];
  assert.deepEqual(await run(), ["gone", "schedule"]);
  assert.deepEqual([store.series.live, store.series.gone.done, store.series.old.done], [undefined, false, true]);
  assert.deepEqual(
    [store.series.gone.teams, store.series.gone.state.score],
    [
      ["a", "b"],
      [2, 1],
    ],
  );
  // Moved: it's asked for again, whatever was known. That stays if GRID has nothing now, but not for other teams.
  store.listed -= HOUR;
  schedule = [node("next", now + 5 * HOUR, 5), node("gone", now - 19 * HOUR)];
  delete states.gone;
  assert.deepEqual(await run(), ["gone", "schedule"]);
  assert.equal(store.series.gone.state.winner, 0);
  store.listed -= HOUR;
  schedule = [schedule[0], node("gone", now - 19 * HOUR, 3, ["a", "c"])];
  assert.deepEqual([await run(), store.series.gone.state], [["gone", "schedule"], undefined]);
  states.gone = state(over);

  // One the key doesn't cover, one GRID stumbles over: the others go on, and nothing is given up.
  const again = () => {
    for (const s of Object.values(store.series)) Object.assign(s, { done: false, next: 0 });
    return run();
  };
  store.series.new = { ...store.series.old, id: "new", state: undefined };
  states.new = state(over);
  errors = { gone: "PERMISSION_DENIED", old: "UNAVAILABLE DEADLINE_EXCEEDED" };
  assert.deepEqual(await again(), ["gone", "new", "old", "old"]); // a second try, in case it was a hiccup
  assert.deepEqual([store.series.gone.done, store.series.old.done, store.series.new.state.winner], [false, false, 0]);
  assert.ok(store.series.gone.next > store.series.old.next && store.series.old.next > now + HOUR);
  assert.ok(store.at >= now);
  errors = { gone: 403, old: 500, new: 404 };
  await again();
  assert.deepEqual([store.series.gone.lost, store.series.old.lost, store.series.new.lost], [true, true, true]);
  errors = {};
  await again();
  assert.equal(store.series.gone.lost, undefined);

  // GRID is down: a few in a row are enough to stop.
  for (let i = 0; i < 20; i += 1) store.series[`old${i}`] = { ...store.series.old, id: `old${i}` };
  errors = Object.fromEntries(Object.keys(store.series).map((id) => [id, 500]));
  await assert.rejects(again, /GRID answered 500/);
  assert.ok(asked.length < 20);

  // It's down while only one match is due: then nothing is up to date either.
  for (const s of Object.values(store.series)) s.done = true;
  Object.assign(store.series.gone, { done: false, next: 0 });
  store.at = 1;
  await assert.rejects(run, /GRID answered 500/);
  assert.equal(store.at, 1);

  // Too many questions: no more of them, and what was asked for isn't lost.
  errors = { gone: "UNAVAILABLE ENHANCE_YOUR_CALM" };
  await assert.rejects(again, /GRID: No/);
  assert.ok(asked.length < 10); // up to four were under way
  assert.deepEqual([store.series.gone.done, store.series.gone.next, store.series.gone.lost], [false, 0, true]);
  errors = { gone: 429 };
  await assert.rejects(again, /GRID answered 429/);
  errors = { gone: 401 };
  await assert.rejects(again, /doesn't accept the key/);
  errors = {};

  // An empty schedule is a mistake as long as there are matches ahead, and one older than two years goes.
  const before = schedule;
  schedule = [];
  store.listed = now - HOUR;
  Object.assign(store.series.gone, { done: false, next: 0 });
  asked.length = 0;
  await assert.rejects(refresh, /empty schedule/);
  assert.ok(store.series.next && asked.includes("gone")); // the matches that are due aren't held up
  schedule = before;
  store.series.old.t = now - 731 * 24 * HOUR;
  await refresh();
  assert.deepEqual([!!store.series.next, store.series.old], [true, undefined]);

  store.at = 1;
  process.env.GRID_API_KEY = "two\nlines"; // the message must not quote it
  await assert.rejects(refresh, (error) => /GRID_API_KEY is missing/.test(error.message) && !/two|lines/.test(error.message));
  process.env.GRID_API_KEY = "wrong";
  store.listed = 0;
  await assert.rejects(refresh, /doesn't accept the key/);
  assert.equal(store.at, 1); // so pages say how old their matches are
});
