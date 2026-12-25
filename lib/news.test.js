import test from "node:test";
import assert from "node:assert/strict";
import { kindOf, poster, teamFinder } from "./news.js";

// Headlines from VLR, October 2026.
const MATCHES = [
  "G2 enters the top four with 2-1 victory over T1",
  "LOUD deafen NRG, secure top-three spot at Champs",
  "100 Thieves pull off the heist against Nongshim RedForce to stay alive in Shanghai",
  "Insane T1 comeback sends Paper Rex into extinction for 2026",
  "G2 shuts down 100 Thieves to advance to Upper Semis",
  "NRG continues Champs form with T1 sweep",
  "LOUD sends Global Esports home to reach playoffs",
  "Team Liquid downs TYLOO to stay alive at Champions Shanghai",
  "Vitality silences LOUD to earn playoff spot",
];
const MOVES = [
  "PCIFIC IGL qpert to enter free agency",
  "BESTIA parts ways with entire Valorant roster",
  "GIANTX adds CyvOph and globeX ahead of Monsters Reloaded 2026",
  "neT leaves GIANTX after one split",
  "ZETA DIVISION allows Xdll to explore options",
];

test("tells match reports from roster moves", () => {
  for (const title of MATCHES) assert.equal(kindOf(title), "match", title);
  for (const title of MOVES) assert.equal(kindOf(title), "move", title);
  assert.equal(kindOf("Champions Shanghai playoff draw revealed"), "other");
  assert.equal(kindOf("LOUD part ways with head coach after 2-0 defeat"), "move", "a move is the news, whatever led to it");
});

const TEAMS =
  "Team Vitality,G2 Esports,Nongshim RedForce,T1,Paper Rex,Team Liquid,MIBR,MIBR Academy,Global Esports,JD Gaming,Gen.G,Yi-Jing,Team RA'AD,A+B [x] {y} | z?*^$,".split(
    ",",
  );
const find = teamFinder(TEAMS.map((name, i) => ({ id: String(i), name })));
const names = (text) => find(text).map((t) => t.name);

test("finds the teams a headline names, however it writes them", () => {
  assert.deepEqual(names("Vitality brings down G2 2-0 to claim upper final berth"), ["Team Vitality", "G2 Esports"]);
  assert.deepEqual(names("G2 eliminates Team Liquid, extending Liquid’s 1-2 group stage curse"), ["G2 Esports", "Team Liquid"]);
  assert.deepEqual(names("T1 eliminates JDG, then Nongshim Redforce and Gen.G"), ["T1", "JD Gaming", "Nongshim RedForce", "Gen.G"]);
  assert.deepEqual(names("Yi-Jing and RA'AD meet A+B [x] {y} | z?*^$"), ["Yi-Jing", "Team RA'AD", "A+B [x] {y} | z?*^$"], "any sign in a name is just a sign");
  assert.deepEqual(names("MIBR Academy signs three"), ["MIBR Academy"], "not MIBR as well");
  assert.deepEqual(names("Global Invitational in T10 form, GenAG"), []);
  assert.deepEqual(teamFinder([])("G2 wins"), []);
  const liquids = teamFinder([{ name: "Team Liquid" }, { name: "Liquid Gaming" }]);
  assert.deepEqual(liquids("Liquid wins"), [{ name: "Team Liquid" }], "a short name two teams share goes to the better one");
});

test("a poster fills the cover's width and stays inside it", () => {
  assert.deepEqual(
    poster("G2 enters the top four").map((l) => l.word),
    ["G2"],
  );
  assert.deepEqual(
    poster("100 Thieves’s run ends").map((l) => l.word),
    ["Thieves", "100"],
    "bottom line first",
  );
  assert.deepEqual(
    poster("A new era for LOUD").map((l) => l.word),
    ["new"],
  );
  for (const title of [...MATCHES, ...MOVES, "x", ""]) {
    for (const l of poster(title)) {
      assert.ok(l.stretch >= 50 && l.stretch <= 150 && l.size > 10, `${title}: ${JSON.stringify(l)}`);
      assert.ok(l.y - l.size * 0.72 > 4, `${title} runs off the top: ${JSON.stringify(l)}`);
    }
  }
});
