import assert from "node:assert/strict";
import { test } from "node:test";
import { analysis, circuitOf, event, player, players, rankings, results, team, teamSeries, upcoming, world } from "./stats.js";

const DAY = 864e5;
const now = Date.UTC(2026, 11, 25, 12);
const NAMES = ["Alpha", "Bravo", "Comet", "Delta", "Echo"];
const five = (t) => ["jett", "sova", "omen", "killjoy", "skye"].map((agent, i) => ({ id: `${t}${i}`, name: `${t}-${i}`, agent }));

// A map 13–7 to one side: it wins 7 of 12 attacking first and 6 of 8 defending, or the other way round.
const map = (name, a, b, winner) => ({
  map: name,
  final: true,
  score: winner ? [7, 13] : [13, 7],
  rounds: winner ? "BBBBBBBaaaaabbbbbbAA" : "AAAAAAAbbbbbaaaaaaBB",
  players: [a, b].flatMap((t, side) =>
    five(t).map((p) => ({
      ...p,
      side,
      k: side === winner ? 16 : 11,
      d: side === winner ? 11 : 16,
      a: 5,
      hs: 0,
      dmg: side === winner ? 3000 : 2300,
      fk: 2,
      kas: 14,
    })),
  ),
});
const played = (id, t, a, b, winner, ev = "group", maps = ["Split", "Haven"]) => ({
  id,
  t,
  bo: 3,
  event: ev,
  teams: [a, b],
  stream: null,
  state: { final: true, score: winner ? [0, 2] : [2, 0], winner, veto: [], games: maps.map((m) => map(m, a, b, winner)) },
});
const store = (series) => ({
  series: Object.fromEntries(series.map((s) => [s.id, s])),
  events: Object.fromEntries(
    [
      ["league", "VCT EMEA 2026", null],
      ["stage", "Group Stage", "league"],
      ["group", "Group A", "stage"],
      ["playoffs", "Playoffs", "league"],
      ["bracket", "", "playoffs"],
    ].map(([id, name, parent]) => [id, { id, name, logo: null, start: "2026-10-01", end: "2027-01-10", prize: 250000, parent }]),
  ),
  teams: Object.fromEntries([
    ...NAMES.map((n) => [n[0], { id: n[0], name: n, tag: n.slice(0, 3), logo: null }]),
    ["T", { id: "T", name: "TBD-1", tag: "TBD", logo: null }],
  ]),
});
const past = [
  ...Array.from({ length: 12 }, (_, i) => played(`p${i}`, now - (60 - i * 4) * DAY, i % 2 ? "A" : "B", i % 2 ? "B" : "A", i % 3 ? (i % 2) ^ 1 : i % 2)), // A wins two of three against B
  played("c1", now - 9 * DAY, "C", "D", 0, "bracket"),
];
const ahead = [
  { id: "next", t: now + 3 * 36e5, bo: 3, event: "bracket", teams: ["A", "B"], stream: null },
  { id: "open", t: now + 5 * DAY, bo: 5, event: "bracket", teams: ["T", "T"], stream: null },
];

test("ratings move from loser to winner and add up", () => {
  const w = world(store([...past, ...ahead]), now);
  const [a, b] = ["A", "B"].map((id) => team(w, id));
  assert.ok(a.rating > 1500 && b.rating < 1500 && Math.abs(a.rating + b.rating - 3000) <= 1);
  a.history.slice(1).forEach((h, i) => assert.equal(h.rating, a.history[i].rating + a.history[i].delta)); // each match starts where the last one ended
  assert.equal(b.history[0].delta, 16); // half of 32 between equals
  assert.deepEqual([a.region, a.rank, a.together, Math.round(a.idle)], ["EMEA", 1, 12, 16]);
  assert.deepEqual(
    rankings(w).map((t) => t.name),
    ["Alpha", "Comet", "Delta", "Bravo"],
  );
  const region = {
    "VCT CN Stage 1 2026": "China",
    "Korea Qualifier Playoffs": "Pacific",
    "Latin America LATAM Qualifier Finals": "Americas",
    "Challengers EMEA Split 1 2026": "Challengers",
    "Game Changers Championship 2026": "Game Changers",
    "Masters London": null,
  };
  for (const [name, circuit] of Object.entries(region)) assert.equal(circuitOf(name), circuit);
  const start = (name) => {
    const s = store([past[0]]);
    s.events.league.name = name;
    return team(world(s, now), "A").history[0].rating;
  };
  assert.deepEqual(Object.keys(region).map(start), [1500, 1300, 1300, 1300, 1200, 1500]);
  // A guest match elsewhere doesn't move a team, and one that hasn't played for months has no rank.
  const guest = store([...past, played("guest", now - DAY, "A", "B", 0, "cup"), played("e", now - 200 * DAY, "E", "D", 0)]);
  guest.events.cup = { ...guest.events.league, id: "cup", name: "VCT CN Cup 2026" };
  const w2 = world(guest, now);
  assert.deepEqual([team(w2, "A").region, team(w2, "E").rank, team(w2, "E").rating], ["EMEA", null, 1516]);
});

test("a finished match keeps the chance from before it, whatever happened since", () => {
  const before = analysis(world(store(past.slice(0, 7)), now), "p6");
  const later = analysis(world(store([...past, ...ahead]), now), "p6");
  for (const key of ["p", "scores", "factors"]) assert.deepEqual(later.prediction[key], before.prediction[key]);
  assert.equal(later.series1.length, 6); // the match itself isn't in its own preview
  assert.equal(later.match.state, "final");
  // Turning its result round changes nothing about the chance either.
  const { p } = analysis(world(store([...past.slice(0, 6), played("p6", past[6].t, ...past[6].teams, 1 - past[6].state.winner)]), now), "p6").prediction;
  assert.equal(p, before.prediction.p);
  // Nor do other maps and results since, or someone who came in for the last map.
  const since = [1, 2, 3, 4].map((i) =>
    played(`s${i}`, now - i * DAY, "B", "A", 0, "group", ["Bind", "Lotus", "Pearl", "Ascent", "Icebox", "Abyss", "Sunset"]),
  );
  const sub = structuredClone(past.slice(0, 7));
  sub[6].state.games[1].players[0].id = "someone";
  const { prediction } = analysis(world(store([...sub, ...since]), now), "p6");
  for (const key of ["p", "scores", "pool", "pairs"]) assert.deepEqual(prediction[key], before.prediction[key]);
  // But someone who started in it does count.
  sub[6].state.games[0].players[0].id = "someone";
  const { pairs } = analysis(world(store(sub), now), "p6").prediction;
  assert.ok(pairs.some(({ a, b }) => a?.id === "someone" || b?.id === "someone"));
});

test("lists: what's ahead with its chance, what's over without, teams to be decided without a name", () => {
  const w = world(store([...past, ...ahead]), now);
  const [next, open] = upcoming(w);
  assert.deepEqual([next.id, next.event, next.series, next.state], ["next", "VCT EMEA 2026", "Playoffs", "upcoming"]);
  assert.equal(next.p, analysis(w, "next").prediction.p);
  assert.ok(next.p > 0.5);
  assert.deepEqual([open.p, open.teams[0].id, Object.keys(analysis(w, "open"))], [null, null, ["match"]]);
  assert.deepEqual([results(w).length, results(w)[0].id, results(w)[0].p], [13, "c1", null]);
  assert.equal(analysis(w, "nothing"), null);
  // One that never started is gone after four hours, and a best of two has no win chance, because it can end 1–1.
  const lost = { ...ahead[0], id: "lost", t: now - 5 * 36e5 };
  const two = { ...ahead[0], id: "two", bo: 2 };
  const draw = { ...two, id: "draw", t: now - DAY, state: { ...past[0].state, score: [1, 1], winner: null } };
  const w2 = world(store([...past, lost, two, draw]), now);
  assert.deepEqual([analysis(w2, "lost"), analysis(w2, "two").prediction, upcoming(w2).map((m) => [m.id, m.p])], [null, null, [["two", null]]]);
  assert.equal(team(w2, "A").history.length, 12); // nobody won the draw, so no rating moves
  // Meetings count for a year.
  const { h2h, meetings } = analysis(world(store([played("long", now - 400 * DAY, "A", "B", 0), ...past, ...ahead]), now), "next");
  assert.deepEqual([h2h.length, meetings.length], [13, 12]);
});

test("a live match counts its score, and is over for the lists once it ends", () => {
  const { state } = past[0];
  const on = {
    ...ahead[0],
    t: now - 36e5,
    state: {
      ...state,
      final: false,
      winner: null,
      score: [1, 0],
      veto: ["Split", "Haven"].map((map, i) => ({ team: i + 1, action: "pick", map })),
      games: [map("Split", "A", "B", 0), { ...map("Haven", "A", "B", 0), final: false, score: [3, 2] }],
    },
  };
  const w = world(store([...past, on]), now);
  const [m] = upcoming(w);
  const { prediction: pr, board } = analysis(w, "next");
  assert.equal(m.state, "live");
  assert.ok(pr.p > pr.before && pr.before > 0.5 && m.p === pr.p);
  assert.match(pr.factors.at(-1).detail, /1–0 in maps, 3–2 on Haven/);
  assert.equal(board.length, 10);
  assert.equal(team(w, "A").history.length, 12); // it doesn't move the rating yet
  assert.deepEqual(upcoming(world(store([...past, { ...on, t: now - DAY }]), now)), []); // nobody plays for a day: GRID never closed it
  // The third map wasn't picked by anyone, so it's the decider.
  const third = { ...on.state, score: [1, 1], games: [...on.state.games.map((g) => ({ ...g, final: true })), { ...map("Bind", "A", "B", 0), final: false }] };
  assert.deepEqual(
    analysis(world(store([...past, { ...on, state: third }]), now), "next").prediction.maps.map((m) => m.map),
    ["Split", "Haven", "Bind"],
  );
});

test("rounds are told apart by side, and a team's numbers add up to its scores", () => {
  const w = world(store(past), now);
  const [last] = teamSeries(w, "A");
  const [g] = last.games;
  const { aw, al, dw, dl, pw, pl } = g.sides;
  assert.deepEqual([aw + dw, al + dl, pw, pl], [g.rf, g.ra, 2, 0]);
  assert.equal(g.comp.length, 5);
  const table = players(w);
  assert.equal(table.length, 10); // Alpha's and Bravo's: the others have too few rounds
  assert.ok(Math.abs(table.reduce((n, p) => n + p.rating * p.rounds, 0) / table.reduce((n, p) => n + p.rounds, 0) - 1) < 0.01); // 1.00 is average
  const p = player(w, "A0");
  assert.deepEqual([p.name, p.team.name, p.agents[0].agent, p.events[0].won + p.events[0].lost], ["A-0", "Alpha", "jett", 12]);
  assert.equal(player(w, "nobody"), null);
});

test("a tournament has its stages in order, tables for groups only, and its teams and best players", () => {
  const e = event(world(store([...past, ...ahead]), now), "league");
  assert.deepEqual(
    e.stages.map((s) => [s.name, s.groups.length, s.matches.length]),
    [
      ["Group Stage", 0, 12],
      ["Playoffs", 0, 3],
    ],
  ); // two teams make no table
  assert.deepEqual([e.status, e.prize, e.teams.length], ["ongoing", "$250,000", 4]);
  assert.equal(e.stars.length, 5);
  assert.deepEqual([event(world(store(past), now), "nothing"), event(world(store(past), now), "stage")], [null, null]); // a stage has no page
  // A third team makes a table, for the group and not for the play-offs.
  const { stages } = event(world(store([...past, played("e1", now - 8 * DAY, "E", "A", 1)]), now), "league");
  assert.deepEqual(
    stages.map((s) => s.groups.map((g) => [g.name, ...g.rows.map((t) => `${t.name} ${t.w}–${t.l}, maps ${t.maps}`)])),
    [[["Group A", "Alpha 9–4, maps 10", "Echo 0–1, maps -2", "Bravo 4–8, maps -8"]], []],
  );
});
