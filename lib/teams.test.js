import assert from "node:assert/strict";
import { test } from "node:test";
import { plain } from "./search.js";
import { findTeams } from "./teams.js";

const team = (name, tag, rating, more = {}) => ({ name, tag, rank: 1, rating, w: 10, l: 10, players: [], ...more });
const five = (...names) => ({ players: names.map((name) => [`id of ${name}`, name]) });
const names = (...how) => findTeams(...how).map((f) => f.team.name);

test("a search ignores case and accents, and puts the closest match first", () => {
  const teams = [
    team("Academy of Leviatán", "AOL", 1900),
    team("Someone Else", "SE", 1800, five("xXleviXx")),
    team("Another", "AN", 1100, five("Levi")),
    team("Leviathan Fans", "LF", 1300),
    team("LEVIATÁN", "LEV", 1200, { rank: null }),
    team("Nobody", "NO", 1700),
  ];
  assert.deepEqual(names(teams, "levi"), ["Leviathan Fans", "LEVIATÁN", "Academy of Leviatán", "Another", "Someone Else"]);
  assert.equal(names(teams, "lev")[0], "LEVIATÁN"); // its tag, so it beats one that plays these days
  assert.deepEqual(names(teams, "leviatan"), ["LEVIATÁN", "Academy of Leviatán"]);
  assert.deepEqual(names(teams, "zzz"), []);
});

test("spaces and dots in a name don't matter", () => {
  const teams = [team("The Gen Gap", "TGG", 1900), team("Gen.G Esports", "GEN", 1500)];
  // It starts with the words, so it comes before the better team that only contains them.
  for (const typed of ["gen g", "geng", "Gen.G"]) assert.deepEqual(names(teams, plain(typed)), ["Gen.G Esports", "The Gen Gap"]);
});

test("a team found through its players says which, and one found by name doesn't", () => {
  const teams = [team("MIBR", "MIBR", 1500, five("aspas", "artzin", "Verno")), team("Aspas and Friends", "AF", 1400, five("aspas"))];
  const [byName, byPlayer] = findTeams(teams, "aspa");
  assert.equal(byName.via, undefined);
  assert.deepEqual(byPlayer.via, ["id of aspas"]);
});

test("every order starts with the teams that play these days", () => {
  const teams = [team("B", "B", 1500), team("a", "A", 1600, { rank: null }), team("C", "C", 1400), team("D", "D", 1550)];
  assert.deepEqual(names(teams), ["D", "B", "C", "a"]);
  assert.deepEqual(names(teams, "", "name"), ["B", "C", "D", "a"]);
});

test("a win rate from fewer than ten matches comes after the others", () => {
  const teams = [
    team("One of one", "1", 1700, { w: 1, l: 0 }),
    team("Nine of nine", "9", 1600, { w: 9, l: 0 }),
    team("Half", "H", 1500, { w: 5, l: 5 }),
    team("Best", "B", 1400, { w: 18, l: 6 }),
    team("None", "N", 1800, { w: 0, l: 0 }),
  ];
  assert.deepEqual(names(teams, "", "wins"), ["Best", "Half", "One of one", "Nine of nine", "None"]);
});
