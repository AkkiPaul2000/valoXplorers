import assert from "node:assert/strict";
import { test } from "node:test";
import { ANNOUNCED, said } from "./announced.js";

test("every announcement has a day, a kind, someone it's about and a link, the newest of a team first", () => {
  for (const [team, list] of Object.entries(ANNOUNCED)) {
    const days = list.map(([day, kind, what, link, note]) => {
      const line = `${team} ${day} ${what}`;
      assert.match(day, /^20\d\d-\d\d-\d\d$/, line);
      assert.ok(Date.parse(day), line);
      assert.ok(["in", "sub", "out", "bench", "stay", "news", "report"].includes(kind), line);
      assert.match(link, /^https:\/\/(x\.com\/\w+\/status\/\d+$|(?!x\.com)[\w.-]+\/\S+$)/, line);
      if (kind === "report" || kind === "bench") assert.ok(note, `${line}: who reports it, or how are they out?`);
      return day;
    });
    assert.deepEqual(days, days.toSorted().reverse(), team);
  }
  const ids = said().flatMap((a) => a.players.flatMap((p) => (p.id ? [[p.id, p.name.toLowerCase()]] : [])));
  for (const [id, name] of ids) assert.equal(name, ids.find(([other]) => other === id)[1], id); // the same number is the same player
});

test("a line becomes an entry with its players, its source and the end of its day", () => {
  const [a, b, c] = said({
    9: [
      ["2026-12-03", "report", "[7 one] and [8 lovers rock] are set to join", "https://www.example.com/a", "A paper"],
      ["2026-12-02", "bench", "7 one, 8 lovers rock, KEN", "https://x.com/Team/status/1", "on the bench"],
      ["2026-12-01", "in", "KEN", "https://www.example.com/b"],
    ],
  });
  assert.deepEqual([a.t, a.players, a.by, a.note], [Date.UTC(2026, 11, 2) - 1, [{ id: null, name: "KEN" }], "example.com", undefined]);
  assert.deepEqual([b.players.map((p) => p.id), b.players[1].name, b.by, b.note, b.text], [["7", "8", null], "lovers rock", "@Team", "on the bench", null]);
  assert.deepEqual([c.players.map((p) => p.name), c.by, c.text.length], [["one", "lovers rock"], "A paper", 43]);
});
