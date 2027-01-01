import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analysis,
  circuitOf,
  clubs,
  cups,
  event,
  events,
  free,
  moves,
  others,
  player,
  players,
  rankings,
  record,
  reports,
  results,
  team,
  teamSeries,
  upcoming,
  world,
} from "./stats.js";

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

test("the search finds who isn't in the player table too, with their team, whoever played last first", () => {
  const list = others(world(store([...past, played("e1", now - 200 * DAY, "E", "D", 0)]), now));
  assert.equal(list.length, 15);
  assert.deepEqual(list.find(([id]) => id === "C0"), ["C0", "C-0", "Com", "Comet"]);
  assert.deepEqual(new Set(list.slice(-5).map(([, , tag]) => tag)), new Set(["Ech"]));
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
  // A walkover says nothing about who plays for them.
  const given = { ...played("given", now - DAY, "C", "B", 0), state: { final: true, score: [1, 0], winner: 0, veto: [], games: [] } };
  assert.ok(event(world(store([...past, given]), now), "league").teams.every((t) => t.players.length === 5));
  assert.deepEqual([event(world(store(past), now), "nothing"), event(world(store(past), now), "stage")], [null, null]); // a stage has no page
  // A third team makes a table, for the group and not for the play-offs.
  const { stages } = event(world(store([...past, played("e1", now - 8 * DAY, "E", "A", 1)]), now), "league");
  assert.deepEqual(
    stages.map((s) => s.groups.map((g) => [g.name, ...g.rows.map((t) => `${t.name} ${t.w}–${t.l}, maps ${t.maps}`)])),
    [[["Group A", "Alpha 9–4, maps 10", "Echo 0–1, maps -2", "Bravo 4–8, maps -8"]], []],
  );
});

test("a record counts a year and the run a team is on", () => {
  const h = (days, win) => ({ date: now - days * DAY, win });
  assert.deepEqual(record([h(400, true), h(300, false), h(20, true), h(10, true)], now), { w: 2, l: 1, share: 2 / 3, streak: 2 });
  assert.equal(record([h(3, true), h(2, false), h(1, false)], now).streak, -2);
  assert.deepEqual(record([], now), { w: 0, l: 0, share: null, streak: 0 });
});

test("a team's squad is everyone who played for it, and a move counts from the first match for the new team", () => {
  // Echo's first player joins Alpha for its last match, in place of Alpha's fifth.
  const join = played("join", now - 5 * DAY, "A", "C", 0);
  for (const g of join.state.games) Object.assign(g.players[4], { id: "E0", name: "E-0" });
  const old = played("e1", now - 100 * DAY, "E", "D", 0);
  const w = world(store([old, ...past, join]), now);
  const alpha = team(w, "A");
  assert.deepEqual(
    alpha.squad.map((p) => [p.id, p.today, p.w + p.l, p.exit]),
    [
      ["A0", true, 13, null],
      ["A1", true, 13, null],
      ["A2", true, 13, null],
      ["A3", true, 13, null],
      ["E0", true, 1, null],
      ["A4", false, 12, null],
    ],
  );
  assert.equal(
    alpha.squad.reduce((n, p) => n + p.maps, 0),
    13 * 2 * 5,
  );
  assert.deepEqual([alpha.w, alpha.l, alpha.streak], [9, 4, 3]); // p10, p11 and this one
  const [story, ...rest] = moves(w);
  assert.deepEqual([story.team.name, story.first.opponent, story.first.win, rest.length], ["Alpha", "Comet", true, 0]);
  assert.deepEqual(
    story.players.map((p) => [p.name, p.from.name, p.back]),
    [["E-0", "Echo", false]],
  );
  // Back at Echo since: gone from Alpha's players, though they played its last match.
  const w2 = world(store([old, ...past, join, played("e2", now - DAY, "E", "D", 0)]), now);
  assert.deepEqual([moves(w2)[0].team.name, moves(w2)[0].players[0].back, moves(w2, 3).length], ["Echo", true, 1]);
  const a = clubs(w2).find((t) => t.id === "A");
  assert.deepEqual([a.players.length, a.form.length, a.form[0].opponent, a.region], [4, 5, "Com", "EMEA"]);
  assert.equal(team(w2, "A").squad.find((p) => p.id === "E0").exit.to.name, "Echo");
  assert.equal(clubs(w2).length, 5);
  assert.deepEqual(team(world(store(ahead), now), "A").squad, []); // hasn't played yet
});

test("people and teams that GRID has twice are one in the squad, and no transfer", () => {
  const again = played("again", now - 5 * DAY, "A", "C", 0);
  for (const g of again.state.games) Object.assign(g.players[0], { id: "X", name: "a-0" });
  const twin = played("twin", now - 3 * DAY, "E2", "D", 0);
  for (const g of twin.state.games) g.players.slice(0, 5).forEach((p, i) => Object.assign(p, five("E")[i]));
  const s = store([...past, again, played("e1", now - 4 * DAY, "E", "D", 0), twin]);
  s.teams.E2 = { ...s.teams.E, id: "E2" };
  const w = world(s, now);
  const { squad, together } = team(w, "A");
  assert.deepEqual([together, squad.length, squad.map((p) => p.w + p.l), squad.find((p) => p.name === "a-0").id], [13, 5, [13, 13, 13, 13, 13], "X"]);
  assert.deepEqual([moves(w), team(w, "E").players.filter((p) => p.exit)], [[], []]);
});

test("what a team announces counts until the next match, and a report changes nothing", () => {
  const say = (days, kind, team, id, text = null) => ({ t: now - days * DAY, kind, team, text, link: `https://x.com/${team}`, by: `@${team}`, players: [id].map(people) });
  const people = (id) => ({ id: /^\w\d$/.test(id) ? id : null, name: id });
  const said = [
    say(15, "out", "A", "A4"),
    say(14, "in", "A", "E0"),
    say(13, "sub", "A", "Newcomer"),
    say(12, "in", "Nobody United", "A3"),
    say(11, "report", "A", "D1", "[D1 D-1] has agreed to join"),
    say(10, "out", "A", "Stranger"), // whose matches have dropped out of the store
  ];
  const old = played("e1", now - 100 * DAY, "E", "D", 0);
  const w = world(store([old, ...past, ...ahead]), now, said);
  const alpha = team(w, "A");
  assert.deepEqual(
    alpha.players.map((p) => [p.name, p.from?.name, !!p.sub, p.teamName]),
    [
      ["A-0", undefined, false, "Alpha"],
      ["A-1", undefined, false, "Alpha"],
      ["A-2", undefined, false, "Alpha"],
      ["E-0", "Echo", false, "Alpha"],
      ["Newcomer", undefined, true, "Alpha"],
    ],
  );
  assert.deepEqual(
    alpha.left.map((p) => [p.name, p.to?.name, p.t === (p.gone ?? p.next.said).t]),
    [
      ["A-3", "Nobody United", true],
      ["A-4", undefined, true],
    ],
  );
  assert.deepEqual(
    alpha.news.map((a) => [a.kind, a.away, a.players[0].name]),
    [
      ["out", false, "Stranger"],
      ["report", false, "D-1"], // and on the page of the team D-1 is in, see below
      ["in", true, "A-3"],
      ["sub", false, "Newcomer"],
      ["in", false, "E-0"],
      ["out", false, "A-4"],
    ],
  );
  assert.deepEqual([free(w).map((p) => p.name), reports(w).map((a) => a.team.name)], [["A-4"], ["Alpha"]]);
  assert.deepEqual(team(w, "D").news.map((a) => [a.kind, a.away, a.team.name]), [["report", true, "Alpha"]]);
  assert.equal(alpha.together, 0);
  // Each move once, also after the first match with the new five; from then on the lineup tells who's there.
  const names = (list) => list.map((m) => `${m.team.name}: ${m.players.map((p) => p.name)}`);
  assert.deepEqual(names(moves(w)), ["Nobody United: A-3", "Alpha: Newcomer", "Alpha: E-0"]);
  const join = played("join", now - 5 * DAY, "A", "C", 0);
  for (const g of join.state.games) Object.assign(g.players[4], { id: "E0", name: "E-0" });
  const after = world(store([old, ...past, join]), now, said);
  assert.deepEqual(names(moves(after)), ["Alpha: A-3", "Nobody United: A-3", "Alpha: Newcomer", "Alpha: E-0"]);
  assert.deepEqual([moves(after).at(-1).first.opponent, team(after, "A").players.map((p) => p.name)], ["Comet", ["A-0", "A-1", "A-2", "A-3", "E-0"]]);
  // Someone's page and card follow, and so does the preview of the next match.
  const [moved, gone] = ["E0", "A4"].map((id) => player(w, id));
  assert.deepEqual([moved.team.name, moved.card.teamName, moved.pastTeams[0].name], ["Alpha", "Alpha", "Echo"]);
  assert.deepEqual([gone.team, gone.card.teamName, gone.gone.kind, gone.pastTeams[0].name], [null, "No team", "out", "Alpha"]);
  const benched = player(world(store(past), now, [{ ...said[0], kind: "bench" }]), "A4");
  assert.deepEqual([benched.team.name, benched.card.teamName, benched.gone.kind], ["Alpha", "Alpha", "bench"]);
  const start = analysis(w, "next").prediction.pairs.flatMap((pair) => (pair.a ? [pair.a.name] : []));
  assert.deepEqual(start.sort(), ["A-0", "A-1", "A-2", "E-0"]);
  // With nobody left, the page shows the last five and where they went.
  const all = world(store(past), now, [{ ...said[0], players: five("A") }]);
  assert.deepEqual([team(all, "A").players.length, team(all, "A").players.every((p) => p.exit && !p.exit.to), clubs(all).find((t) => t.id === "A").players], [5, true, []]);
});

test("someone who hasn't played for months keeps the numbers of their last 90 days, with the date", () => {
  const w = world(store(past), now + 200 * DAY);
  const last = past.findLast((s) => s.teams.includes("A")).t;
  assert.equal(players(w).length, 0);
  const [ace] = team(w, "A").players;
  assert.deepEqual([ace.name, ace.then, ace.role], ["A-0", last, "Duelist"]);
  assert.deepEqual([ace.rating, ace.rolePct], [player(w, "A0").card.rating, players(w, last + DAY).find((p) => p.id === "A0").rolePct]);
  assert.equal(player(w, "A0").agents[0].maps, ace.maps);
  // Comet's only match is too short for a role score, now or then.
  const { card } = player(world(store(past), now), "C0");
  assert.deepEqual([card.maps, card.rolePct, card.role, card.then], [2, undefined, "Duelist", past.at(-1).t]);
  assert.equal(player(world(store(past), now), "A0").card.then, undefined);
});

test("GRID's number behind a name that was taken is left out", () => {
  const s = store(past);
  s.teams.A.name = "Alpha (1)";
  assert.equal(team(world(s, now), "A").name, "Alpha");
});

test("the champion is who won the final, and nobody when that can't be told", () => {
  const won = (name, ...finals) => {
    const s = store(finals.map(([a, b, winner, stage = "one"], i) => ({ ...played(`f${i}`, now - (40 - i) * DAY, a, b, winner, stage), bo: 5 })));
    s.events.cup = { ...s.events.league, id: "cup", name, start: "2026-11-01", end: "2026-12-01" };
    s.events.one = { ...s.events.cup, id: "one", name: "Playoffs", parent: "cup" };
    s.events.two = { ...s.events.one, id: "two", name: "Regional Qualifier" };
    return event(world(s, now), "cup").won.map((t) => t.name);
  };
  const three = [
    ["A", "C", 0],
    ["A", "B", 0],
    ["B", "C", 1],
    ["B", "D", 1],
  ];
  assert.deepEqual(won("VCT EMEA Kickoff 2026", ...three), ["Alpha"]); // three finals: the last one is for third place
  assert.deepEqual(won("Challengers EMEA", ...three), []);
  assert.deepEqual(won("Masters London", ["A", "B", 0], ["B", "C", 0], ["A", "B", 1]), ["Bravo"]); // through the lower bracket
  assert.deepEqual(won("Challengers KR", ["A", "B", 0], ["C", "D", 0, "two"]), ["Alpha"]); // then there was a qualifier for the next one
});

test("tournaments know who won them, and who's likely to play in the next ones", () => {
  const cup = (id, name, start, end) => [id, { id, name, logo: null, start, end, prize: 0, parent: null }];
  const slot = (id, event, days, more) => ({ id, t: now + days * DAY, bo: 3, event, teams: ["T", "T"], stream: null, ...more });
  const make = (series) => {
    const s = store([...past, ...series]);
    s.events.league.end = "2026-12-17";
    Object.assign(
      s.events,
      Object.fromEntries([
        cup("qual", "Europe Qualifier Playoffs", "2026-12-18", "2026-12-20"),
        cup("kick", "VCT EMEA Kickoff", "2027-01-14", "2027-02-08"),
        cup("masters", "Masters Seoul", "2027-02-20", "2027-03-10"),
        cup("cup1", "VCT EMEA Cup 1", "2027-04-29", "2027-05-03"),
        cup("qual2", "Türkiye Qualifier Playoffs", "2026-12-21", "2026-12-23"),
        cup("kr1", "Challengers KR Split 1 2027", "2027-01-20", "2027-03-01"),
        cup("kr2", "Challengers KR Split 2 2026", "2026-05-01", "2026-06-01"),
      ]),
    );
    s.teams["94"] = { id: "94", name: "Fnatic", tag: "FNC", logo: null }; // the only partner team this store has
    return world(s, now);
  };
  const final = { ...played("final", now - 8.5 * DAY, "C", "D", 1, "bracket"), bo: 5 };
  const quals = [played("q1", now - 6 * DAY, "A", "B", 0, "qual"), played("q2", now - 5 * DAY, "C", "E", 1, "qual")];
  const korea = [played("k1", now - 200 * DAY, "D", "E", 0, "kr2")];
  const slots = [slot("s1", "kick", 20), slot("s2", "masters", 60), slot("s3", "kr1", 26)];
  const w = make([final, ...quals, ...korea, ...slots]);
  const by = Object.fromEntries(events(w).map((e) => [e.id, e]));
  assert.deepEqual(
    ["league", "qual", "kr2", "kick"].map((id) => by[id].won.map((t) => t.name)),
    [["Delta"], ["Alpha", "Echo"], [], []], // a last match that wasn't a best of five is no final
  );
  const likely = (id) => by[id].field.teams.map((t) => `${t.name}: ${t.why}`).sort();
  assert.deepEqual(likely("kick"), [
    "Alpha: Won the Europe Qualifier",
    "Echo: Won the Europe Qualifier",
    "Fnatic: Partner team",
  ]);
  assert.deepEqual([by.kick.field.open, by.kick.field.teams.find((t) => t.id === "A").via, by.kick.field.teams[0].players.length], [9, "qual", 5]);
  assert.deepEqual(likely("kr1"), ["Delta: Played the last one", "Echo: Played the last one"]);
  assert.ok(by.masters.field.teams.every((t) => / in EMEA on rating$/.test(t.why)) && by.masters.field.teams.length === 3);
  assert.deepEqual([by.league.field, event(w, "kick").field.teams.length], [null, 3]);
  // Calls: the ones ahead with those teams, the ones that are over with their winner, no qualifiers.
  const { open, won } = cups(w);
  assert.deepEqual([open.map((e) => [e.id, e.teams.length]), Object.keys(won), won.league.name], [
    [
      ["kick", 3],
      ["kr1", 2],
      ["masters", 3],
    ],
    ["league"],
    "Delta",
  ]);
  // A partner team that's only a name in lib/partners.js, before and after GRID has it.
  const pacific = (teams) => {
    const s = store([...past, slot("p1", "pac", 20)]);
    s.events.pac = { ...s.events.league, id: "pac", name: "VCT Pacific Kickoff", start: "2027-01-14", end: "2027-02-08" };
    Object.assign(s.teams, teams);
    return event(world(s, now), "pac").field.teams.map((t) => [t.id, t.name]);
  };
  assert.deepEqual(pacific({}), [
    [null, "Crazy Raccoon"],
    [null, "GAM Esports"],
  ]);
  assert.deepEqual(pacific({ 5: { id: "5", name: "Crazy raccoon", tag: "CR", logo: null } })[0], ["5", "Crazy raccoon"]);
  // A later VCT tournament: whoever played the Kickoff, until its own qualifiers have winners. Nobody has a sure place in it.
  const kickoff = [played("k", now - 2 * DAY, "A", "B", 0, "kick"), slot("c1", "cup1", 9)];
  const after = (...more) => event(make([...quals, ...kickoff, ...more]), "cup1").field;
  assert.deepEqual(after().teams.map((t) => `${t.name}: ${t.why}`).sort(), ["Alpha: Played the last one", "Bravo: Played the last one"]);
  const { teams, open: left } = after(played("q3", now - DAY, "C", "E", 0, "qual2"));
  assert.deepEqual([teams.map((t) => `${t.name}: ${t.why}`), left], [["Comet: Won the Türkiye Qualifier"], 1]);
  // Nobody has come through a qualifier that's still on.
  assert.deepEqual(
    event(make([...quals, slot("q9", "qual", 1), slots[0]]), "kick").field.teams.map((t) => t.why),
    ["Partner team"],
  );
  // It starts with its first match, not with the day, and calls are open until then.
  const morning = { ...make([...quals, slots[0]]), now: Date.UTC(2027, 0, 14, 1) };
  assert.deepEqual([event(morning, "kick").status, cups(morning).open[0].start], ["upcoming", slots[0].t]);
  // Teams that are out count as such, also those who wait for their opponent, and a tournament that has begun speaks for itself.
  const named = make([...quals, slot("s1", "kick", 20, { teams: ["B", "T"] })]);
  assert.equal(event(named, "kick").field.teams.find((t) => t.id === "B").why, "On the schedule");
  assert.deepEqual(
    event(named, "kick").teams.map((t) => t.name),
    ["Bravo"],
  );
  assert.equal(event(make([...quals, played("on", now - DAY, "A", "B", 0, "kick"), slot("s1", "kick", 20)]), "kick").field, null);
});
