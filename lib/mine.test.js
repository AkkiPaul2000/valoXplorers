import assert from "node:assert/strict";
import { test } from "node:test";
import { PLACES, add, agreement, callOf, closed, compare, gradeCups, listText, move, readCalls, readList, remove, same } from "./mine.js";

const list = (names) => [...names].map((name) => ({ id: `id ${name}`, name }));
const names = (teams) => teams.map((t) => t.name).join("");
// Teams with their ratings: rated({ A: 1600, B: 1500 })
const rated = (ratings) => Object.entries(ratings).map(([name, rating]) => ({ id: `id ${name}`, name, rating }));

test("a team moves to any place, and not past either end", () => {
  const teams = list("ABCD");
  assert.equal(names(move(teams, "id C", 1)), "ACBD");
  assert.equal(names(move(teams, "id A", 3)), "BCDA");
  assert.equal(names(move(teams, "id A", -1)), "ABCD");
  assert.equal(names(move(teams, "id D", 4)), "ABCD");
  assert.equal(names(move(teams, "id B", 99)), "ACDB");
  assert.equal(names(move(teams, "id X", 0)), "ABCD"); // taken out in another tab
  assert.equal(names(teams), "ABCD");
});

test("a new team comes last, once, and in a full list instead of the last one", () => {
  const [x] = list("X");
  assert.equal(names(add([], x)), "X");
  assert.equal(names(add(list("AB"), x)), "ABX");
  assert.equal(names(add(list("AXB"), x)), "AXB");
  const full = list("ABCDEFGHIJ");
  assert.equal(full.length, PLACES);
  assert.equal(names(add(full, x)), "ABCDEFGHIX");
  assert.deepEqual(add([], { ...x, logo: "…", rating: 1500 }), [x]); // only what's needed is kept
  assert.equal(names(remove(full, "id C")), "ABDEFGHIJ");
  assert.equal(names(remove(full, "id X")), "ABCDEFGHIJ");
});

test("a damaged list gives what can be used of it", () => {
  for (const nothing of [null, undefined, "ABC", 5, true, {}, { 0: "A" }]) assert.equal(readList(nothing), null);
  assert.deepEqual(readList([]), []); // emptied on purpose
  const mixed = [null, 1, "A", [], { id: "1" }, { id: 2, name: "B" }, { id: "3", name: null }, { id: "4", name: "D", more: 1 }];
  assert.deepEqual(readList(mixed), [{ id: "4", name: "D" }]);
  assert.equal(names(readList([...list("AB"), ...list("AC")])), "ABC");
  assert.equal(readList(list("ABCDEFGHIJKLM")).length, PLACES);
});

test("each team is compared with its place by rating among the same teams", () => {
  const all = rated({ A: 1600, B: 1500, C: 1400, D: 1300, Other: 1550 });
  const rows = compare(list("BCAD"), all);
  assert.deepEqual(
    rows.map((t) => [t.name, t.ours, t.off]),
    [
      ["B", 2, 1],
      ["C", 3, 1],
      ["A", 1, -2],
      ["D", 4, 0],
    ],
  );
  assert.deepEqual(agreement(rows), { same: 4, pairs: 6, share: 4 / 6 });
  assert.equal(agreement(compare(list("ABCD"), all)).share, 1);
  assert.equal(agreement(compare(list("DCBA"), all)).share, 0);
});

test("teams level on rating are right in either order", () => {
  const all = rated({ A: 1500, B: 1500, C: 1400 });
  for (const order of ["ABC", "BAC"]) {
    const rows = compare(list(order), all);
    assert.deepEqual(
      rows.map((t) => t.off),
      [0, 0, 0],
    );
    assert.deepEqual(agreement(rows), { same: 2, pairs: 2, share: 1 });
  }
  assert.equal(agreement(compare(list("AB"), all)).share, null);
});

test("a team we no longer have stays in the list, by its name, and the others are compared without it", () => {
  const rows = compare(list("GAB"), rated({ A: 1600, B: 1500 }));
  assert.deepEqual(
    rows.map((t) => [t.name, t.ours, t.off]),
    [
      ["G", null, null],
      ["A", 1, 0],
      ["B", 2, 0],
    ],
  );
  assert.deepEqual(agreement(rows), { same: 1, pairs: 1, share: 1 });
  assert.deepEqual(agreement(compare(list("G"), [])), { same: 0, pairs: 0, share: null });
  assert.deepEqual(agreement([]), { same: 0, pairs: 0, share: null });
});

test("a team that has a new name is shown by it", () => {
  assert.equal(compare([{ id: "1", name: "Old" }], [{ id: "1", name: "New", rating: 1500 }])[0].name, "New");
});

test("the text to copy has a line for each team", () => {
  assert.equal(listText(list("AB"), "https://x.test/rankings"), "My Valorant top 2:\n1. A\n2. B\nMake your own: https://x.test/rankings");
});

const cup = { id: "7", name: "Kickoff", start: 1000, status: "upcoming" };
const vit = { id: "90", name: "Team Vitality", tag: "VIT" };
const call = (team, more = {}) => ({ ...callOf(cup, team), ...more });

test("calls close at the start, or when it's being played already", () => {
  assert.equal(closed(cup, 999), false);
  assert.equal(closed(cup, 1000), true);
  assert.equal(closed({ ...cup, status: "ongoing" }, 0), true);
});

test("a team is the same by id, and by name when one of them has none", () => {
  assert.equal(same(vit, { id: "90", name: "Vitality" }), true);
  assert.equal(same(vit, { id: "91", name: "Team Vitality" }), false); // a second team of that name
  assert.equal(same({ id: null, name: "Crazy Raccoon" }, { id: "5", name: "CRAZY RACCOON" }), true); // it has played since
  assert.equal(same({ id: "5", name: "KRÜ" }, { id: null, name: "Kru" }), true);
  assert.equal(same({ id: null, name: "GAM Esports" }, { id: null, name: "Weibo Gaming" }), false);
});

test("a call is right, wrong, waiting for the end, or without a known result", () => {
  const calls = {
    1: call(vit, { start: 1 }),
    2: call({ id: null, name: "Crazy Raccoon", tag: "CR" }, { start: 2 }),
    3: call(vit, { start: 3 }),
    7: call(vit, { start: 7 }),
    8: call(vit, { start: 8 }),
  };
  const won = { 1: vit, 2: { id: "5", name: "Crazy Raccoon", tag: "CR" }, 3: { id: "83", name: "Team Liquid", tag: "TL" }, 4: vit };
  const g = gradeCups(calls, { open: [cup], won });
  assert.deepEqual(
    g.list.map((c) => [c.key, c.right, c.on, c.won?.tag]),
    [
      ["8", null, false, undefined],
      ["7", null, true, undefined],
      ["3", false, false, "TL"],
      ["2", true, false, "CR"],
      ["1", true, false, "VIT"],
    ],
  );
  assert.deepEqual([g.right, g.over], [2, 3]);
  assert.deepEqual([g.list[0].cup, g.list[0].name, g.list[0].tag], ["Kickoff", "Team Vitality", "VIT"]); // all there is to show
  assert.deepEqual(gradeCups({}, { open: [], won: {} }), { list: [], over: 0, right: 0 });
});

test("damaged calls give what can be used of them", () => {
  for (const nothing of [null, undefined, "abc", 5, [], [vit]]) assert.deepEqual(readCalls(nothing), {});
  const half = { cup: "A", name: "B", id: 90, start: "soon", tag: {} };
  const saved = { 7: call(vit), 8: null, 9: 5, 10: { cup: "A" }, 11: half, constructor: call(vit), x: call(vit) };
  assert.deepEqual(readCalls(saved), { 7: call(vit), 11: { cup: "A", name: "B", id: null, start: 0, tag: "B" } });
  assert.deepEqual(readCalls(JSON.parse(JSON.stringify({ 7: call(vit) }))), { 7: call(vit) });
});
