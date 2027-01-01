import assert from "node:assert/strict";
import { test } from "node:test";
import { getNews, headlineOf, inForm, kindOf, parseFeed, teamFinder, winsOf, withRoles } from "./news.js";

const LINK = "https://www.vlr.gg/805941/a-headline";
const item = (title, link = LINK, date = "Thu, 31 Dec 2026 12:26:09 IST") => `<item>
    <title>${title}</title>
    <link>${link}</link>
    <guid isPermaLink="true">${link}</guid>
    <pubDate>${date}</pubDate>
    <description>A teaser nobody asked for.</description>
    </item>`;
const rss = (...items) => `<?xml version="1.0" encoding="utf-8" ?>
<rss version="2.0"><channel><title>VLR.gg</title><link>https://www.vlr.gg</link>${items.join("\n")}</channel></rss>`;
const titles = (...items) => parseFeed(rss(...items)).map((n) => n.title);

test("the feed becomes headlines with their link and day", () => {
  assert.deepEqual(parseFeed(rss(item("KRÜ &amp; G2 &#8211; &quot;go&#x22;"), item("<![CDATA[ T1's\n <b>win</b> ]]>", LINK, "some day"))), [
    { title: 'KRÜ & G2 – "go"', url: LINK, date: Date.UTC(2026, 11, 31, 12, 26, 9) },
    { title: "T1's <b>win</b>", url: LINK, date: null },
  ]);
  assert.equal(titles(...Array(30).fill(item("Again"))).length, 20);
});

test("nothing in the feed is trusted", () => {
  for (const link of ["https://www.vlr.gg.io/1", "https://example.com/www.vlr.gg/1", "http://www.vlr.gg/1", "https://www.vlr.gg/1 2", "javascript:1", ""])
    assert.deepEqual(titles(item("Elsewhere", link)), [], link);
  assert.deepEqual(titles(item("")), []);
  assert.deepEqual(titles(item("a &constructor; b &#x110000;&#xZZ;&#0;&#xD800; c &; d")), ["a &constructor; b c &; d"]);
  assert.equal(titles(item("long ".repeat(200)))[0].length, 201);
  for (const other of ["", "<html><title>Just a moment</title></html>", "<item>", "<item><title>Cut off"]) assert.deepEqual(parseFeed(other), []);
});

test("VLR is asked once in half an hour, and nobody waits when there are headlines from before", async (t) => {
  let now = 1e12;
  let answer = () => new Response("", { status: 503 });
  const ask = t.mock.method(globalThis, "fetch", async () => answer());
  t.mock.method(Date, "now", () => now);
  t.mock.method(console, "warn", () => {});
  const news = async (on = true) => (await getNews(on)).map((n) => n.title);
  const later = (minutes) => (now += minutes * 60000);

  assert.deepEqual(await news(false), []);
  assert.equal(ask.mock.callCount(), 0, "not at all when headlines are switched off");
  assert.deepEqual(await news(), []);
  answer = () => new Response(rss(item("First")));
  later(29);
  assert.deepEqual(await news(), []);
  assert.equal(ask.mock.callCount(), 1, "a failure counts too");
  later(2);
  assert.deepEqual(await Promise.all([news(), news()]), [["First"], ["First"]]);
  answer = () => new Response(rss(item("Second")));
  later(31);
  assert.deepEqual(await news(), ["First"]);
  await globalThis.vlrFeed.loading;
  assert.deepEqual(await news(), ["Second"]);
  for (answer of [() => new Response("<html>"), () => Promise.reject(new Error("offline"))]) {
    later(31);
    await news();
    await globalThis.vlrFeed.loading;
    assert.deepEqual(await news(), ["Second"]);
  }
  assert.equal(ask.mock.callCount(), 5);
});

// Headlines from VLR, October and December 2026.
const KINDS = {
  match: [
    "G2 enters the top four with 2-1 victory over T1",
    "LOUD deafen NRG, secure top-three spot at Champs",
    "100 Thieves pull off the heist against Nongshim RedForce to stay alive in Shanghai",
    "Insane T1 comeback sends Paper Rex into extinction for 2026",
    "G2 shuts down 100 Thieves to advance to Upper Semis",
    "NRG continues Champs form with T1 sweep",
    "LOUD sends Global Esports home to reach playoffs",
    "Vitality silences LOUD to earn playoff spot",
    "FNATIC prevails at Red Bull Home Ground 2026",
    "EMEA Kickoff OQ Recap: Barça, Mandatory, Galatasaray, and Mix My Miks",
    "VCT China Kickoff opening matches drawn",
  ],
  transfer: [
    "PCIFIC IGL qpert to enter free agency",
    "BESTIA parts ways with entire Valorant roster",
    "neT leaves GIANTX after one split",
    "ZETA DIVISION allows Xdll to explore options",
    "LOUD part ways with head coach after 2-0 defeat",
    "KIWOOM DRX parts with Flicker, XoNs, NGen, apeX",
    "KRÜ signs Darker, Shyy, benG, raised, and david to assemble all-new five",
    "GAM loads up coaching booth with Platoon and Aimix Strange",
    "EDward Gaming ushers in new era with Rossy, iamgrq, yosemite",
    "Weibo Gaming announces BABYBAY and Razziss",
    "TYLOO looks to climb the food chain with Sharks",
    "Aurora Gaming begins trialing Rarga, mepeezy, and d3nZ",
    "Team Heretics finishes retool with hiro, chloric, Jamelinho213",
    "saadhak to stand in for YFP flyuh at Americas Kickoff LCQ",
  ],
  other: ["'That should have been me:' Sato has Champs ambitions with 'scary' G2 team", "Riot announces new agent"],
};

test("tells moves from match reports", () => {
  for (const [kind, all] of Object.entries(KINDS)) for (const title of all) assert.equal(kindOf(title), kind, title);
});

test("finds the teams a headline names, however it writes them", () => {
  const TEAMS = [
    ["Team Vitality", "VIT"],
    ["Team Liquid", "TL"],
    ["Liquid Gaming", "LG"],
    ["G2 Esports", "G2"],
    ["Nongshim RedForce", "NS"],
    ["T1", "T1"],
    ["MIBR", "MIBR"],
    ["MIBR ACADEMY", "MIBR"],
    ["JD GAMING", "JDG"],
    ["Gen.G", "GEN"],
    ["Kiwoom DRX", "KRX"],
    ["DRX", "DRX"],
    ["KRÜ Visa", "KRU"],
    ["Fnatic", "FNC"],
    ["A TEAM", "AT"],
    ["2GAME Esports", "2G"],
    ["QT DIG ∞", "QTD"],
    ["Sharper Esports", "SP"],
    ["LFT", "LFT"],
    ["1M", "1M"],
    ["∞", undefined],
  ];
  const find = teamFinder(TEAMS.map(([name, tag]) => ({ name, tag })));
  const names = (title) => find(title).map((t) => t.name);
  assert.deepEqual(names("Vitality brings down G2 2-0 to claim upper final berth"), ["Team Vitality", "G2 Esports"]);
  assert.deepEqual(names("G2 eliminates Team Liquid, extending Liquid’s 1-2 group stage curse"), ["G2 Esports", "Team Liquid"]);
  assert.deepEqual(names("T1 eliminates JDG, then Nongshim Redforce and Gen.G"), ["T1", "JD GAMING", "Nongshim RedForce", "Gen.G"]);
  assert.deepEqual(names("FNATIC and 'KRÜ' meet A Team, 2G"), ["Fnatic", "KRÜ Visa", "A TEAM", "2GAME Esports"]);
  assert.deepEqual(names("Pacific Recap: QT DIG∞, Sharper"), ["QT DIG ∞", "Sharper Esports"]);
  assert.deepEqual(names("MIBR Academy signs three from KIWOOM DRX"), ["MIBR ACADEMY", "Kiwoom DRX"], "and neither MIBR nor DRX");
  assert.deepEqual(names("Group A, Team Liquid first"), ["Team Liquid"], "not A TEAM");
  assert.deepEqual(names("A team gets sharper: LFT stream hits 1M viewers at at ∞ –"), []);
});

test("a move makes a headline, however many players there are", () => {
  const players = [{ name: "Saadhak" }, { name: "moose" }, { name: "toozy" }, { name: "Jerrwin" }, { name: "Notexxd" }];
  const told = (n) => headlineOf({ team: { name: "YFP" }, players: players.slice(0, n) });
  assert.deepEqual([1, 2, 5].map(told), ["Saadhak moved to YFP", "Two players moved to YFP", "Five players moved to YFP"]);
  const back = { name: "Saadhak", back: true };
  const again = (...players) => headlineOf({ team: { name: "YFP" }, players });
  assert.deepEqual([again(back), again(back, back), again(back, players[1])], ["Saadhak is back at YFP", "Two players are back at YFP", "Two players moved to YFP"]);
});

test("everyone in a move gets their own role", async () => {
  const roles = { 1: "Duelist", 2: "Sentinel", 3: "Controller" };
  const moves = [{ players: [{ id: "1" }, { id: "2" }] }, { players: [{ id: "3" }] }];
  const told = await withRoles(moves, async (id) => ({ card: { role: roles[id] } }));
  assert.deepEqual(told, [{ players: [{ id: "1", role: "Duelist" }, { id: "2", role: "Sentinel" }] }, { players: [{ id: "3", role: "Controller" }] }]);
});

test("a win is told from the winner's side", () => {
  const match = (a, b, ...maps) => ({
    teams: [
      { id: "a", score: a, winner: a > b },
      { id: "b", score: b, winner: b > a },
    ],
    maps: maps.map((score) => ({ map: "Lotus", score })),
  });
  const wins = winsOf([match(1, 2, [13, 4], [8, 13], [11, 13]), match(1, 0, [13, 0]), match(1, 1)], [{ id: "b", w: 3, l: 1, streak: 2 }]);
  assert.deepEqual(
    wins.map((m) => [m.winner.id, m.winner.score, m.winner.w, m.loser.score, m.maps.map((g) => g.score.join("-")).join()]),
    [
      ["b", 2, 3, 1, "4-13,13-8,13-11"],
      ["a", 1, undefined, 0, "13-0"],
    ],
  );
});

test("form is about teams that play these days", () => {
  const club = (id, w, l, streak, rank = 1) => ({ id, w, l, streak, rank, share: w + l ? w / (w + l) : null });
  const playing = [club("a", 5, 5, 2), club("b", 12, 4, -1), club("c", 9, 3, 4), club("d", 9, 0, 9), club("e", 1, 9, 2), club("f", 0, 0, 0)];
  const { rates, runs } = inForm([club("gone", 30, 0, 30, null), ...playing]);
  assert.equal(rates.map((c) => c.id).join(), "b,c,a,e", "nine wins of nine are too few to tell");
  assert.equal(runs.map((c) => c.id).join(), "d,c,a,e");
});
