// What the site shows, worked out from the store (lib/grid.js): ratings, rankings, lists, team and player numbers. Pure.
// Whatever takes `at` only uses what was known at that moment, so a match that's over still gets the chance from before it.
import { currentPool, eloProb, momentum, predict, primaryRole, scoreRoles } from "./model.js";
import { GONE } from "./announced.js";
import { decide } from "./decision.js";
import { dateRange } from "./season.js";
import { VCT } from "./partners.js";
import { month } from "./teams.js";

const HOUR = 36e5;
const DAY = 24 * HOUR;
const YEAR = 365 * DAY;

// ---------- Teams and their ratings ----------

// Which region or circuit a tournament belongs to, by its name: "VCT EMEA Stage 2 2026", "Korea Qualifier Playoffs". null: teams
// from all over.
const CIRCUITS = [
  ["Game Changers", /game changers/i],
  ["Challengers", /challengers|ascension/i],
  ["Americas", /america|latam|brazil/i],
  ["EMEA", /emea|europe|mena|türkiye|turkey/i],
  ["Pacific", /pacific|asia|japan|korea|\bsea\b/i],
  ["China", /china|\bcn\b/i],
];
export const circuitOf = (name) => CIRCUITS.find(([, words]) => words.test(name))?.[0] ?? null;

// Plain Elo: a series moves at most this many points from the loser to the winner. A new team starts at 1500, and lower where
// the top teams don't play, so that beating each other there doesn't make them look ready for it.
const STEP = 32;
const startIn = (event) => (/game changers/i.test(event) ? 1200 : /challengers|qualifier|lcq/i.test(event) ? 1300 : 1500);

// Everything the other functions read, from the store: every series in order, and each team's rating after each of them. said: what teams
// have announced (lib/announced.js).
export function world({ series: stored, events, teams: listed }, now = Date.now(), said = []) {
  // GRID numbers a team whose name was taken: "GIANTX (1)".
  const teams = Object.fromEntries(Object.entries(listed).map(([id, t]) => [id, { ...t, name: t.name.replace(/ \(\d+\)$/, "") }]));
  const lines = {};
  const line = (id) => (lines[id] ??= [...(events[events[id].parent] ? line(events[id].parent) : []), events[id]]); // the whole tournament first
  const known = (id) => !!teams[id] && !/^tbd\b/i.test(teams[id].name);
  const all = Object.values(stored)
    .filter((s) => s.teams.length === 2 && (over(s) || live({ now }, s) || ahead({ now }, s))) // not what never started or never ended
    .map((s) => ({ ...s })) // the store moves on while this is being read
    .sort((a, b) => a.t - b.t);
  const series = Object.fromEntries(all.map((s) => [s.id, s]));
  // Matches with a winner on the server: no walkovers, and no draws in a best of two, which hardly anyone plays any more.
  const finals = all.filter((s) => s.state?.final && s.state.winner != null && s.state.games.length && s.teams.every(known));

  const clubs = {};
  const seen = {}; // player → [{ s, side }], the series they played and for which side
  for (const s of finals) {
    const [{ name: event }] = line(s.event);
    const pair = s.teams.map((id) => (clubs[id] ??= { ...teams[id], elo: startIn(event), history: [], series: [] }));
    const step = STEP * ((s.state.winner === 0 ? 1 : 0) - eloProb(pair[0].elo, pair[1].elo));
    const before = pair.map((c) => Math.round(c.elo));
    pair.forEach((c, i) => {
      c.elo += i ? -step : step;
      c.series.push(s);
      c.history.push({
        matchId: s.id,
        date: s.t,
        opponent: pair[1 - i].name,
        event,
        win: s.state.winner === i,
        rating: before[i],
        oppRating: before[1 - i],
        delta: Math.round(c.elo) - before[i],
      });
    });
    for (const [id, side] of new Map(s.state.games.flatMap((g) => g.players.map((p) => [p.id, p.side])))) (seen[id] ??= []).push({ s, side });
  }
  // At home where most of the last ten series were, so one guest match doesn't move a team.
  for (const c of Object.values(clubs)) {
    const last = c.series.slice(-10).flatMap((s) => circuitOf(line(s.event)[0].name) ?? []);
    c.region = Object.entries(Object.groupBy(last.reverse(), (r) => r)).sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? "International";
  }
  // Ranked within a region: whoever has played in the last 120 days.
  const active = Object.values(clubs).filter((c) => c.series.at(-1).t > now - 120 * DAY);
  for (const list of Object.values(Object.groupBy(active, (c) => c.region))) list.sort((a, b) => b.elo - a.elo).forEach((c, i) => (c.rank = i + 1));
  const tours = Object.entries(Object.groupBy(all, (s) => line(s.event)[0].id)).map(([id, list]) => ({ e: events[id], list }));
  const w = { now, series, events, teams, all, finals, clubs, seen, tours, line, known, pools: new Map(), tables: new Map(), analyses: new Map() };
  w.said = said.map((a) => ({ ...a, team: idOf(w, a.team) })).filter((a) => teams[a.team] || !/^\d+$/.test(a.team));
  w.stints = stintsOf(w);
  return w;
}

// A team that GRID had no id for when it was written down goes by its name until there is one.
const idOf = (w, key) => (!/^\d+$/.test(key) && Object.values(w.teams).find((t) => t.name.toLowerCase() === key.toLowerCase())?.id) || key;
const badge = (w, key) => {
  const { name = key, tag = key, logo = null } = w.teams[key] ?? {};
  return { id: w.teams[key] ? key : null, name, tag, logo };
};
const sameTeam = (w, a, b) => a === b || badge(w, a).name === badge(w, b).name; // GRID has some teams twice

// Where everyone has been, in order, with an entry for each time they joined a team: { team, from, to, s and side: their first match for it,
// said: the announcement it began with, gone: the one that ended it or put them on the bench }. An announcement counts until the player's next
// match, which may tell otherwise. By GRID's id, or by name for someone it hasn't got. Someone who's only known to have left has no entry.
function stintsOf(w) {
  const all = {};
  for (const [id, seen] of Object.entries(w.seen)) all[id] = seen.map(({ s, side }) => ({ t: s.t, team: s.teams[side], s, side }));
  for (const said of w.said.filter((a) => !a.text))
    for (const { id, name } of said.players) (all[id ?? name] ??= []).push({ t: said.t, team: said.team, said, name });
  for (const key in all) {
    const stints = [];
    for (const { t, team, s, side, said, name } of all[key].sort((a, b) => a.t - b.t)) {
      const last = stints.at(-1);
      const there = last && sameTeam(w, last.team, team);
      if (GONE.includes(said?.kind)) {
        if (there) last.gone = said;
      } else if (there) {
        last.to = t;
        if (s && !last.s) Object.assign(last, { s, side });
        delete last.gone;
      } else stints.push({ team, from: t, to: t, s, side, said, name });
    }
    if (stints.length) all[key] = stints;
    else delete all[key];
  }
  return all;
}

const nameOf = (w, key) => (w.seen[key] ? nameIn(w.seen[key].at(-1).s, key) : w.stints[key].find((x) => x.name).name);
// Someone as the pages link to them: without an id there's no page.
const face = (w, key) => ({ id: w.seen[key] ? key : null, name: nameOf(w, key) });
const began = (x) => !x.s && x.said?.kind !== "stay"; // announced, and hasn't played for them yet

// The maps in play at a moment: whatever anyone played last.
function poolAt(w, at) {
  const day = dayOf(w, at);
  if (!w.pools.has(day)) {
    const last = w.finals.filter((s) => s.t < day).slice(-300);
    w.pools.set(day, currentPool(last.reverse().flatMap((s) => s.state.games)));
  }
  return w.pools.get(day);
}
// Days apart count as different moments, hours don't.
const dayOf = (w, at) => (at < w.now ? Math.floor(at / DAY) * DAY : w.now);

// A team as it stood at a moment: what it had played by then and the rating that gave it.
function club(w, id, at) {
  const c = w.clubs[id] ?? { ...w.teams[id], region: null, history: [], series: [] };
  const history = c.history.filter((h) => h.date < at);
  const series = c.series.slice(0, history.length);
  const last = history.at(-1);
  const five = (s) => lineup(s, s.teams.indexOf(id));
  const now = series.length ? five(series.at(-1)) : [];
  const same = (p, q) => p.id === q.id || p.name.toLowerCase() === q.name.toLowerCase(); // GRID has some people twice
  const other = series.findLastIndex((s) => five(s).some((p) => !now.some((q) => same(p, q))));
  const still = at < w.now ? now : roster(w, id);
  return {
    ...c,
    history,
    series,
    rating: last ? last.rating + last.delta : null,
    rank: at < w.now ? null : (c.rank ?? null), // ranks are today's
    momentum: momentum(history),
    together: now.every((p) => still.some((q) => same(p, q))) ? series.length - 1 - other : 0, // matches of today's five
    idle: last ? (at - last.date) / DAY : null,
  };
}

// Who played for a side, in the last map of a series or another.
const lineup = (s, side, map = -1) => (s.state.games.at(map)?.players ?? []).filter((p) => p.side === side);

export const rankings = (w) =>
  Object.values(w.clubs)
    .filter((c) => c.rank <= 10)
    .sort((a, b) => a.rank - b.rank)
    .map(({ id, name, tag, logo, region, rank, elo }) => ({ id, name, tag, logo, region, rank, rating: Math.round(elo) }));

// ---------- Series from one side ----------

// Rounds won and lost attacking and defending, and pistol rounds. rounds: see trim in lib/grid.js.
function sidesOf(rounds, i) {
  const n = (c) => rounds.split(c).length - 1;
  const pistols = [rounds[0], rounds[12]].filter(Boolean);
  const pw = pistols.filter((c) => /a/i.test(c) === (i === 0)).length;
  const [aw, al, dw, dl] = i ? [n("B"), n("a"), n("b"), n("A")] : [n("A"), n("b"), n("a"), n("B")];
  return { aw, al, dw, dl, pw, pl: pistols.length - pw };
}

const flip = ([a, b], i) => (i ? [b, a] : [a, b]);

function outcome(w, s, i) {
  const { name, tag, logo } = w.teams[s.teams[1 - i]];
  const [rf, ra] = flip(s.state.score, i);
  return { id: s.id, date: s.t, event: w.line(s.event)[0].name, opponent: name, oppTag: tag, oppLogo: logo, rf, ra, win: s.state.winner === i };
}

function row(w, s, i) {
  return {
    ...outcome(w, s, i),
    games: s.state.games
      .filter((g) => g.final)
      .map((g) => {
        const [rf, ra] = flip(g.score, i);
        const comp = g.players.filter((p) => p.side === i && p.agent).map((p) => p.agent);
        return { date: s.t, map: g.map, rf, ra, comp, sides: sidesOf(g.rounds, i) };
      }),
  };
}

// A team's series up to a moment, newest first.
export const teamSeries = (w, id, at = w.now) =>
  (w.clubs[id]?.series ?? [])
    .filter((s) => s.t < at)
    .map((s) => row(w, s, s.teams.indexOf(id)))
    .reverse();

// Series won and lost in the 12 months up to a moment. streak: 3 after three wins in a row, -2 after two losses.
export function record(history, at = Date.now()) {
  const year = history.filter((h) => h.date > at - YEAR);
  const won = year.filter((h) => h.win).length;
  const run = history.length - 1 - history.findLastIndex((h) => h.win !== history.at(-1).win);
  return { w: won, l: year.length - won, share: year.length ? won / year.length : null, streak: history.at(-1)?.win ? run : -run || 0 };
}

// Every team there's a match of, best rated first: its record, its last five results (opponents by tag, as the browser gets all of this) and
// who played last. rank: null when it hasn't played for 120 days.
export const clubs = (w) =>
  Object.values(w.clubs)
    .map((c) => ({
      ...badge(w, c.id),
      region: c.region,
      rank: c.rank ?? null,
      rating: Math.round(c.elo),
      ...record(c.history, w.now),
      form: c.series
        .slice(-5)
        .reverse()
        .map((s) => {
          const { id, date, oppTag, rf, ra, win } = outcome(w, s, s.teams.indexOf(c.id));
          return { id, date, opponent: oppTag, rf, ra, win };
        }),
      players: roster(w, c.id).map(({ id, name }) => ({ id, name })),
    }))
    .sort((a, b) => b.rating - a.rating);

const lastFive = (w, id) => {
  const last = w.clubs[id]?.series.at(-1);
  return last ? lineup(last, last.teams.indexOf(id)) : [];
};

// Who's in a team today, as far as anyone has said: the five of its last map, without those who have left it, and whoever it has named since.
// For someone who hasn't played for it yet: said, the announcement, and from, the team before. Substitutes come last.
function roster(w, id) {
  const last = w.clubs[id]?.series.at(-1)?.t ?? 0;
  const named = w.said.filter((a) => a.team === id && a.t > last && !a.text).flatMap((a) => a.players.map((p) => p.id ?? p.name));
  const there = (x) => x && !x.gone && sameTeam(w, x.team, id);
  return [...new Set([...lastFive(w, id).map((p) => p.id), ...named])]
    .filter((key) => there(w.stints[key]?.at(-1)))
    .map((key) => {
      const [x, before] = w.stints[key].toReversed();
      return { ...face(w, key), ...(began(x) && { said: x.said, from: before ? badge(w, before.team) : null, sub: x.said.kind === "sub" }) };
    })
    .sort((a, b) => !!a.sub - !!b.sub);
}

// How someone left a team, when they aren't there any more: { t, gone: the announcement, to: the team they're in now, next: how that began }.
function exitOf(w, key, id) {
  const stints = w.stints[key];
  const i = stints.findLastIndex((x) => sameTeam(w, x.team, id));
  const { gone } = stints[i] ?? {};
  const [next, last] = [stints[i + 1], stints.at(-1)];
  if (i < 0 || (!gone && !next)) return null;
  return { t: gone?.t ?? next.from, gone, next, to: last === stints[i] || last.gone ? null : badge(w, last.team) };
}

// Who has left a team since its last match or in the last 120 days, the latest first.
function leavers(w, id) {
  const since = Math.min(w.clubs[id]?.series.at(-1)?.t ?? w.now, w.now - 120 * DAY);
  const here = roster(w, id).map((p) => p.name.toLowerCase()); // GRID has some people twice
  return Object.keys(w.stints)
    .map((key) => ({ ...face(w, key), ...exitOf(w, key, id) }))
    .filter((p) => p.t > since && !here.includes(p.name.toLowerCase()))
    .sort((a, b) => b.t - a.t);
}

// What has been said about a team or a player, the latest first. from: the team each player came from. away: it's about another team, which took
// someone from this one or, in news and reports, wants someone who's in this one or has left it for none.
function news(w, { team, player }) {
  const own = new Set(team && [...roster(w, team), ...leavers(w, team).filter((p) => !p.to)].map((p) => p.id));
  const theirs = ({ text }) => (text ? (p) => own.has(p.id) : (p) => p.from && sameTeam(w, p.from.id ?? p.from.name, team));
  return w.said
    .map((a) => {
      const players = a.players.map((p) => {
        const stints = w.stints[p.id ?? p.name] ?? [];
        const before = stints[stints.findIndex((x) => x.said === a) - 1];
        return { ...(stints.length ? face(w, p.id ?? p.name) : p), from: before ? badge(w, before.team) : null };
      });
      const away = !!team && a.team !== team;
      return { ...a, team: badge(w, a.team), away, players: away && !a.text ? players.filter(theirs(a)) : players };
    })
    .filter((a) => (player ? a.players.some((p) => p.id === player) : !a.away || a.players.some(theirs(a))))
    .reverse();
}
// What's said about everyone, without the signings and farewells, which moves() and free() have.
export const reports = (w) => news(w, {}).filter((a) => a.text);

// The last 120 days of maps (at most 40), newest first: "current" form and strats.
export const recentGames = (series, at = Date.now()) =>
  series
    .filter((s) => s.date > at - 120 * DAY)
    .flatMap((s) => s.games)
    .slice(0, 40);

// ---------- Players ----------

// Everyone's totals over these series, by player or whatever `by` gives for them (nothing leaves them out).
function tally(list, by = (p) => p.id) {
  const totals = new Map();
  for (const s of list)
    for (const g of s.state.games)
      for (const p of g.players) {
        const key = by(p, s);
        if (!key) continue;
        if (!totals.has(key)) totals.set(key, { id: p.id, maps: 0, rounds: 0, k: 0, d: 0, a: 0, dmg: 0, fk: 0, kas: 0, agents: {} });
        const t = totals.get(key);
        Object.assign(t, { id: p.id, name: p.name, team: s.teams[p.side] }); // the latest, as lists run oldest first
        t.maps += 1;
        t.rounds += g.score[0] + g.score[1];
        for (const k of ["k", "d", "a", "dmg", "fk", "kas"]) t[k] += p[k];
        if (p.agent) t.agents[p.agent] = (t.agents[p.agent] ?? 0) + 1;
      }
  return [...totals].map(([key, t]) => ({ ...t, key }));
}

// Per round. rating: kills, damage and survival against the average pro, 1.00 being average; survival counts for 0.7.
function perRound(t, average) {
  const n = t.rounds || 1;
  const [kpr, adr, dpr] = [t.k / n, t.dmg / n, t.d / n];
  const rating = average ? (kpr / average.kpr + adr / average.adr + (0.7 * (1 - dpr)) / (1 - average.dpr)) / 2.7 : null;
  return { maps: t.maps, rounds: t.rounds, rating, kd: t.k / (t.d || 1), kas: t.kas / n, adr, kpr, apr: t.a / n, fkpr: t.fk / n, dpr };
}

const LEAST = 100; // rounds in 90 days to be in the table

// The player table: everyone with enough rounds in the 90 days up to a moment, with their role score.
export function players(w, at = w.now) {
  const until = dayOf(w, at);
  if (!w.tables.has(until)) {
    const rows = tally(w.finals.filter((s) => s.t > until - 90 * DAY && s.t < until)).filter((t) => t.rounds >= LEAST);
    const sum = (k) => rows.reduce((n, t) => n + t[k], 0);
    const average = rows.length ? perRound({ rounds: sum("rounds"), k: sum("k"), d: sum("d"), dmg: sum("dmg"), a: 0, fk: 0, kas: 0 }) : null;
    const label = until === w.now ? today : person;
    const list = scoreRoles(rows.map((t) => ({ ...label(w, t), ...perRound(t, average), agents: pool(t) })));
    w.tables.set(until, { average, list });
  }
  return w.tables.get(until).list;
}

// Everyone else who has played in these two years, for the search, whoever played last first: [id, name, their team's tag, its name]
export function others(w) {
  const table = new Set(players(w).map((p) => p.id));
  return Object.entries(w.seen)
    .filter(([id]) => !table.has(id))
    .sort(([, a], [, b]) => b.at(-1).s.t - a.at(-1).s.t)
    .map(([id]) => {
      const { name, team, teamName } = today(w, { id, name: nameOf(w, id) });
      return [id, name, team, teamName];
    });
}
const nameIn = (s, id) => s.state.games.flatMap((g) => g.players).find((p) => p.id === id).name;

const pool = (t) =>
  Object.entries(t.agents)
    .map(([agent, n]) => ({ agent, pct: Math.round((100 * n) / t.maps) }))
    .sort((a, b) => b.pct - a.pct);

function person(w, { id, name, team }) {
  const { tag, name: teamName, logo } = badge(w, team);
  return { id, name, team: tag, teamId: w.teams[team] ? team : null, teamName, teamLogo: logo };
}
// With the team they're in by now. Someone on the bench still is.
function today(w, { id, name }) {
  const { team, gone } = w.stints[id].at(-1);
  return gone?.kind === "out" ? { id, name, team: "", teamId: null, teamName: "No team", teamLogo: null } : person(w, { id, name, team });
}

// A side's five with their numbers from the table; without enough rounds there are none, and no role.
function five(w, s, side, at, map) {
  const table = new Map(players(w, at).map((p) => [p.id, p]));
  return lineup(s, side, map).map(
    (p) => table.get(p.id) ?? { ...person(w, { ...p, team: s.teams[side] }), role: "Unknown", agents: p.agent ? [{ agent: p.agent, pct: 100 }] : [] },
  );
}

// The same for a match that's ahead: whoever is in the team today. Of more than five, the new ones are the likeliest to start.
function expected(w, id) {
  const table = new Map(players(w).map((p) => [p.id, p]));
  return roster(w, id)
    .filter((p) => !p.sub)
    .sort((a, b) => !!b.said - !!a.said)
    .slice(0, 5)
    .map((p) => table.get(p.id) ?? { ...person(w, { ...p, team: id }), role: "Unknown", agents: p.id ? card(w, p.id).agents : [] });
}

// The numbers on someone's card: today's row of the table or, when they aren't in it, how they stood after their last match, from the 90 days
// up to it. then: the day of that match, until: the end of those 90 days. With too few rounds for a row there's no role score.
function card(w, id) {
  const row = (at) => players(w, at).find((p) => p.id === id);
  const current = row(w.now);
  if (current) return current;
  const then = w.seen[id].at(-1).s.t;
  const until = dayOf(w, then + DAY);
  const last = row(then + DAY);
  if (last) return { ...last, ...today(w, last), then, until };
  const mine = tally(ninety(w, id, until), (p) => p.id === id)[0];
  const agents = pool(mine);
  return { ...today(w, mine), ...perRound(mine, w.tables.get(until).average), agents, role: primaryRole(agents), then, until };
}
const ninety = (w, id, until) => w.seen[id].map(({ s }) => s).filter((s) => s.t > until - 90 * DAY && s.t < until);

export function player(w, id) {
  const seen = w.seen[id];
  if (!seen) return null;
  const own = card(w, id);
  const until = own.until ?? w.now;
  const { average } = w.tables.get(until);
  const mine = tally(ninety(w, id, until), (p) => p.id === id && (p.agent || "?"));
  const maps = mine.reduce((n, t) => n + t.maps, 0);
  // The team they're in first, unless they've left it: then there's none. Someone on the bench still has one.
  const teams = w.stints[id].toReversed().map((x, i) => {
    const [a, b] = [month(x.from), month(x.gone?.t ?? x.to)];
    return { ...badge(w, x.team), note: !i && x.gone?.kind !== "out" ? `Since ${a}` : a === b ? a : `${a} – ${b}` };
  });
  const { gone } = w.stints[id].at(-1);
  const left = gone?.kind === "out";
  const results = seen.map(({ s, side }) => row(w, s, side)).reverse();
  const events = Object.values(Object.groupBy(seen, ({ s }) => w.line(s.event)[0].id)).map((list) => {
    const root = w.line(list[0].s.event)[0];
    const won = list.filter(({ s, side }) => s.state.winner === side).length;
    return { id: root.id, name: root.name, logo: root.logo, last: list.at(-1).s.t, won, lost: list.length - won };
  });
  return {
    id,
    name: nameIn(seen.at(-1).s, id),
    card: own,
    agents: mine
      .filter((t) => t.key !== "?")
      .map((t) => ({ agent: t.key, use: t.maps / maps, ...perRound(t, average) }))
      .sort((a, b) => b.maps - a.maps),
    team: left ? null : teams[0],
    pastTeams: left ? teams : teams.slice(1),
    gone, // the announcement that they left or are on the bench
    news: news(w, { player: id }),
    results: results.slice(0, 10),
    events: events.sort((a, b) => b.last - a.last),
  };
}

export function team(w, id) {
  if (!w.known(id)) return null;
  const c = club(w, id, w.now);
  const now = roster(w, id);
  const full = (p) => ({ ...p, ...(p.id ? card(w, p.id) : { ...person(w, { ...p, team: id }), role: "Unknown", agents: [] }) });
  return {
    ...c,
    ...record(c.history, w.now),
    // Today's or, when nobody of the last five is there any more, those five, each with how they left.
    players: now.length ? now.map(full) : lastFive(w, id).map((p) => ({ ...full({ id: p.id, name: p.name }), exit: exitOf(w, p.id, id) })),
    left: leavers(w, id),
    news: news(w, { team: id }),
    squad: squad(w, id),
  };
}

// Everyone who has played for a team in these two years, with their numbers there: today's players first, then whoever played last.
// from, to: their first and last match for it. exit: how someone left. By name, as GRID has some people twice.
function squad(w, id) {
  const { series = [] } = w.clubs[id] ?? {};
  const now = new Set(roster(w, id).map((p) => p.id));
  players(w);
  const { average } = w.tables.get(w.now);
  const names = {};
  const nick = (p) => (names[p.id] ??= nameIn(w.seen[p.id].at(-1).s, p.id).toLowerCase());
  return tally(series, (p, s) => s.teams[p.side] === id && nick(p))
    .map((t) => {
      const seen = Object.keys(names).flatMap((x) => (names[x] === t.key ? w.seen[x] : []));
      const mine = seen.filter(({ s, side }) => s.teams[side] === id).sort((a, b) => a.s.t - b.s.t);
      const won = mine.filter(({ s, side }) => s.state.winner === side).length;
      return {
        ...perRound(t, average),
        id: t.id,
        name: t.name,
        agents: pool(t),
        role: primaryRole(pool(t)),
        today: now.has(t.id),
        from: mine[0].s.t,
        to: mine.at(-1).s.t,
        w: won,
        l: mine.length - won,
        exit: exitOf(w, t.id, id),
      };
    })
    .sort((a, b) => b.today - a.today || b.to - a.to || b.maps - a.maps);
}

// Who came to which team in the last days, the latest first, with an entry for everyone a team announced on one day or brought along to one match.
// Each player has the team they came from (null: we don't know), back: they had played for this one before, and by and link: who announced it.
// Without an announcement it counts from their first match for the team. first: how that went, once they've played it.
export function moves(w, days = 90) {
  const found = new Map();
  for (const [key, stints] of Object.entries(w.stints))
    stints.forEach(({ team, from, s, side, said }, i) => {
      if (from < w.now - days * DAY || (said ? said.kind === "stay" : !i)) return;
      const group = `${said ? said.t : s.id} ${team}`;
      if (!found.has(group)) found.set(group, { key: group, date: from, team: badge(w, team), announced: !!said, first: null, players: [] });
      const move = found.get(group);
      if (s && !(move.first?.date < s.t)) move.first = outcome(w, s, side);
      const back = stints.slice(0, i).some((x) => sameTeam(w, x.team, team));
      move.players.push({ ...face(w, key), from: i ? badge(w, stints[i - 1].team) : null, back, sub: said?.kind === "sub", by: said?.by, link: said?.link });
    });
  return [...found.values()].sort((a, b) => b.date - a.date);
}

// Who has left a team in the last days and isn't known to have another, the latest first.
export const free = (w, days = 90) =>
  Object.entries(w.stints)
    .map(([key, stints]) => ({ ...stints.at(-1), key }))
    .filter(({ gone }) => gone?.t > w.now - days * DAY)
    .map(({ key, team, gone }) => ({ ...face(w, key), team: badge(w, team), gone }))
    .sort((a, b) => b.gone.t - a.gone.t);

// ---------- Matches ----------

const live = (w, s) => !!s.state && !s.state.final && w.now - s.t < DAY / 2;
const ahead = (w, s) => !s.state && !s.done && s.t > w.now - 4 * HOUR; // GRID is minutes late, and matches start late
const over = (s) => !!s.state?.final;

// The stage and round under a tournament or a stage: "Playoffs: Final".
const label = (line) =>
  line
    .slice(1)
    .map((e) => e.name)
    .filter(Boolean)
    .join(": ");

// A match as lists show it.
function item(w, s) {
  const line = w.line(s.event);
  return {
    id: s.id,
    time: s.t,
    bo: s.bo,
    state: over(s) ? "final" : live(w, s) ? "live" : "upcoming",
    event: line[0].name,
    eventId: line[0].id,
    icon: line[0].logo,
    series: label(line),
    teams: s.teams.map((id, i) =>
      w.known(id)
        ? {
            id,
            name: w.teams[id].name,
            tag: w.teams[id].tag,
            logo: w.teams[id].logo,
            score: s.state?.score[i] ?? null,
            winner: over(s) && s.state.winner === i,
          }
        : { id: null, name: "TBD", tag: "TBD", logo: null, score: null, winner: false },
    ),
    p: over(s) ? null : chance(w, s),
  };
}

// The same number as on the match page; none when a team is new to us.
function chance(w, s) {
  const { prediction: pr } = analysis(w, s.id);
  return pr?.checks.rating ? pr.p : null;
}

export const upcoming = (w) => {
  const list = w.all.filter((s) => live(w, s) || ahead(w, s));
  return [...list.filter((s) => s.state), ...list.filter((s) => !s.state)].map((s) => item(w, s));
};
export const results = (w, n = 60) =>
  w.finals
    .slice(-n)
    .reverse()
    .map((s) => ({ ...item(w, s), maps: s.state.games.map(({ map, score }) => ({ map, score })) }));

// Bans and picks are on record; the map nobody chose is the decider.
function vetoOf({ veto, games }, pool) {
  if (!veto.length || veto.some((v) => v.action === "decider")) return veto;
  const open = (maps) => maps.filter((m) => !veto.some((v) => v.map === m));
  const [map, more] = [...new Set([...open(games.map((g) => g.map)), ...open(pool)])];
  return map && (!more || games.some((g) => g.map === map)) ? [...veto, { team: 0, action: "decider", map }] : veto;
}

// One match with everything the model makes of it, from what was known before map one and, once it's on, its score.
export function analysis(w, id) {
  const s = w.series[id];
  if (!s) return null;
  if (!w.analyses.has(id)) w.analyses.set(id, analyse(w, s));
  return w.analyses.get(id);
}

function analyse(w, s) {
  const at = s.state ? s.t : w.now;
  const teams = s.teams.map((id) => (w.known(id) ? club(w, id, at) : null));
  const line = w.line(s.event);
  const state = over(s) ? "final" : live(w, s) ? "live" : "upcoming";
  const match = {
    id: s.id,
    time: s.t,
    bo: s.bo,
    state,
    event: line[0].name,
    eventId: line[0].id,
    eventIcon: line[0].logo,
    series: label(line),
    stream: s.stream,
    score: s.state?.score ?? null,
    winner: s.state?.winner ?? null,
    unsure: !!s.state?.unsure,
    games: s.state?.games ?? [],
    teams: teams.map((t) => t && { id: t.id, name: t.name, tag: t.tag, logo: t.logo }),
  };
  if (!teams.every(Boolean)) return { match };

  const [team1, team2] = teams;
  const [series1, series2] = teams.map((t) => teamSeries(w, t.id, at));
  // The five who started; before that, who should.
  const lineups = teams.map((t, i) => (s.state?.games.length ? five(w, s, i, at, 0) : expected(w, t.id)));
  const h2h = series1.filter((x) => w.series[x.id].teams.includes(team2.id));
  const meetings = h2h.filter((x) => x.date > at - 365 * DAY); // the last 12 months
  const wins = meetings.filter((x) => x.win).length;
  const map = state === "live" && s.state.games.find((g) => !g.final); // the one being played
  const pool = poolAt(w, at);
  // A best of two can end 1–1, and the model only knows winners.
  const prediction =
    s.bo === 2
      ? null
      : predict({
          bo: s.bo,
          t1: { name: team1.name, rating: team1.rating, lineup: lineups[0], games: recentGames(series1, at) },
          t2: { name: team2.name, rating: team2.rating, lineup: lineups[1], games: recentGames(series2, at) },
          h2h: { w1: wins, w2: meetings.length - wins, n: meetings.length },
          pool,
          veto: s.state && vetoOf(s.state, pool),
          score: state === "live" && s.state.games.length ? s.state.score : null,
          rounds: map ? map.score : null,
        });
  // Everyone who played, over all its maps, best first.
  const peers = players(w, at);
  const { average } = w.tables.get(dayOf(w, at));
  const board = tally(s.state ? [s] : [])
    .map((t) => ({ ...person(w, t), ...perRound(t, average), k: t.k, d: t.d, a: t.a, side: s.teams.indexOf(t.team), agents: Object.keys(t.agents) }))
    .sort((x, y) => y.rating - x.rating);
  return {
    match,
    team1,
    team2,
    series1,
    series2,
    h2h,
    meetings,
    prediction,
    decision: prediction && decide(prediction, { t1: team1, t2: team2 }),
    board,
    peers,
  };
}

// ---------- Tournaments ----------

const money = (n) => (n ? `$${n.toLocaleString("en-US")}` : "");

// GRID's days where it has them, else those of the first and last match. first: when the first match starts, as a day begins hours earlier.
function spanOf(w, e, list) {
  const first = list[0].t;
  const start = Date.parse(e.start) || first;
  const end = Date.parse(e.end) || list.at(-1).t;
  const open = list.some((s) => live(w, s) || ahead(w, s));
  const status = list.some((s) => s.state) || first <= w.now ? (open || w.now < end + DAY ? "ongoing" : "completed") : "upcoming";
  return { start, first, end, dates: dateRange(start, end, w.now), status };
}
const head = (w, e, list) => {
  const span = spanOf(w, e, list);
  const won = span.status === "completed" ? winners(w, e, list).map((id) => badge(w, id)) : [];
  return { id: e.id, name: e.name, logo: e.logo, prize: money(e.prize), prizeValue: e.prize, ...span, won };
};

const QUALIFIER = /qualif|lcq|last chance/i;

// The matches a team left some tournaments on, when it won them: in a knockout, everyone else has been beaten. [[team, series]]
function unbeaten(list) {
  const last = new Map();
  for (const s of list) if (over(s) && s.state.winner != null) s.teams.forEach((id, i) => last.set(id, s.state.winner === i && s));
  return [...last].filter(([, s]) => s);
}

// Who won a tournament that's over; nobody when it can't be told. A qualifier has as many winners as places. Elsewhere it's whoever took the
// last match, if that's a final (a best of five) and everyone else in its stage has lost one. Else there was another final, or one that GRID
// has no result of. The Kickoffs have three: the last one is for third place, and the champion never lost.
function winners(w, e, list) {
  if (QUALIFIER.test(e.name)) return unbeaten(list).length > 4 ? [] : unbeaten(list).map(([id]) => id);
  const stage = (s) => w.line(s.event)[1];
  const last = list.findLast((s) => over(s) && !QUALIFIER.test(stage(s)?.name)); // after the final, some play a qualifier for the next one
  if (last?.bo !== 5 || last.state.winner == null) return [];
  const champion = last.teams[last.state.winner];
  const own = list.filter((s) => stage(s) === stage(last) && over(s) && s.state.winner != null);
  const lost = new Set(own.map((s) => s.teams[1 - s.state.winner]));
  const others = [...new Set(own.flatMap((s) => s.teams))].filter((id) => id !== champion && !lost.has(id));
  if (!others.length) return [champion];
  return /^vct\b.*kickoff/i.test(e.name) && others.length === 1 ? others : [];
}

const ORDER = ["ongoing", "upcoming", "completed"];
// won: the winner of one that's over. field: who's likely to play in one that's ahead, and how many places are open.
export const events = (w) =>
  w.tours
    .map(({ e, list }) => ({ ...head(w, e, list), field: field(w, e, list) }))
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || (a.status === "upcoming" ? a.start - b.start : b.end - a.end));

// ---------- Who's likely to play ----------

// Two seasons of the same thing: "Challengers KR Split 1 2027" and "Challengers KR Split 2 2026".
const kin = (name) => name.toLowerCase().replace(/\b(20\d\d|kickoff|stage|cup|split|season|\d+)\b|\s/g, "");
const WORLD = /^(masters|champions)\b/i; // three teams from each region, and four

// GRID lists a tournament weeks before it names the teams. Until then this is who should be in it, each with the reason (via: the tournament
// that is the reason): in the VCT whoever came through its qualifiers and, for the Kickoffs, the region's partner teams (lib/partners.js); for
// Masters and Champions the best-rated of every region; for the rest, and until there are qualifiers, whoever played the last time. null when
// it has begun, when its teams are out, or when there's nothing to go by.
function field(w, e, list) {
  if (list.some((s) => s.state) || !list.some((s) => ahead(w, s))) return null;
  const why = new Map();
  // key: an id, or the name of a team GRID had no id for when it was written down. An id that isn't in the store (yet) is an open place.
  const add = (key, reason, via = null) => {
    const id = idOf(w, key);
    if (!why.has(id) && (!/^\d+$/.test(key) || w.known(id))) why.set(id, { why: reason, via });
  };
  for (const id of list.flatMap((s) => s.teams)) if (w.known(id)) add(id, "On the schedule");
  const named = why.size;
  const others = w.tours.filter((x) => x.e !== e && x.list[0].t < list[0].t);
  const before = others.filter((x) => kin(x.e.name) === kin(e.name)).sort((a, b) => b.list[0].t - a.list[0].t)[0];
  const last = [...new Set(before?.list.flatMap((s) => s.teams).filter(w.known))];
  let places = last.length;
  if (WORLD.test(e.name)) {
    const each = /^masters/i.test(e.name) ? 3 : 4;
    places = 4 * each;
    for (const region of ["Americas", "EMEA", "Pacific", "China"])
      for (const c of Object.values(w.clubs)) if (c.region === region && c.rank <= each) add(c.id, `#${c.rank} in ${region} on rating`);
  } else if (/^vct\b/i.test(e.name) && !QUALIFIER.test(e.name)) {
    const circuit = circuitOf(e.name);
    const league = /kickoff/i.test(e.name) && VCT[new Date(list[0].t).getUTCFullYear()]?.[circuit];
    if (league) {
      places = 12;
      for (const id of league.partners) add(id, "Partner team");
      for (const id in league.through) add(id, `Won ${league.through[id]}`);
    }
    const same = others.filter((x) => circuitOf(x.e.name) === circuit);
    const since = Math.max(0, ...same.filter((x) => /^vct\b/i.test(x.e.name) && !QUALIFIER.test(x.e.name)).map((x) => x.list.at(-1).t));
    const qualifiers = same.filter((x) => QUALIFIER.test(x.e.name) && spanOf(w, x.e, x.list).status === "completed").flatMap((x) => x.list);
    for (const [id, s] of unbeaten(qualifiers.filter((s) => s.t > since).sort((a, b) => a.t - b.t))) {
      const [root] = w.line(s.event);
      add(id, `Won the ${root.name.replace(/ (playoffs|finals?)$/i, "")}`, root.id);
    }
  }
  if (why.size === named) for (const id of last) add(id, "Played the last one", before.e.id);
  if (!why.size || named >= places) return null;
  const teams = [...why].map(([id, reason]) => ({
    ...badge(w, id),
    region: w.clubs[id]?.region ?? null,
    rank: w.clubs[id]?.rank ?? null,
    rating: w.clubs[id] ? Math.round(w.clubs[id].elo) : null,
    ...reason,
    players: roster(w, id),
  }));
  return { teams: teams.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)), open: Math.max(0, places - teams.length) };
}

// The tournaments to call a winner for: the ones that are on or ahead (open), with the teams in them or likely to be, and who won the ones that
// are over, by id. Qualifiers have several winners, so they're left out.
export function cups(w) {
  const all = events(w).filter((e) => !QUALIFIER.test(e.name));
  return {
    open: all
      .filter((e) => e.status !== "completed")
      .map(({ id, name, logo, dates, first, status, field }) => ({
        ...{ id, name, logo, dates, start: first, status },
        teams: (field?.teams ?? event(w, id).teams).map(({ id, name, tag, logo, rating }) => ({ id, name, tag, logo, rating })),
      }))
      .filter((e) => e.teams.length > 1),
    won: Object.fromEntries(all.filter((e) => e.won.length).map(({ id, won: [{ id: team, name, tag }] }) => [id, { id: team, name, tag }])),
  };
}

// Wins and losses in these series: matches, then maps, then rounds.
function standings(w, list) {
  const table = {};
  for (const s of list) {
    s.teams.forEach((id, i) => {
      if (!w.known(id)) return; // the other one may be known already
      const t = (table[id] ??= { id, name: w.teams[id].name, tag: w.teams[id].tag, logo: w.teams[id].logo, w: 0, l: 0, maps: 0, rounds: 0 });
      if (!over(s)) return;
      const lead = ([a, b]) => (i ? b - a : a - b);
      if (s.state.winner != null) t[s.state.winner === i ? "w" : "l"] += 1;
      t.maps += lead(s.state.score);
      t.rounds += s.state.games.reduce((n, g) => n + lead(g.score), 0);
    });
  }
  return Object.values(table).sort((a, b) => b.w - b.l - (a.w - a.l) || b.maps - a.maps || b.rounds - a.rounds);
}

// A tournament: its stages in order, their matches and group tables, the teams and its best players.
export function event(w, id) {
  const e = w.events[id];
  if (!e || e.parent) return null;
  const list = w.all.filter((s) => w.line(s.event)[0] === e);
  const stages = [...Map.groupBy(list, (s) => w.line(s.event)[1] ?? e)].map(([stage, own]) => {
    const groups = [...Map.groupBy(own, (s) => w.line(s.event))]
      .filter(([line]) => !/play|final|bracket|knockout|eliminat|qualif|seeding|^round/i.test(label(line)))
      .map(([line, of]) => ({ name: label(line.slice(1)), rows: standings(w, of) }))
      .filter((g) => g.rows.length > 2)
      .sort((x, y) => x.name.localeCompare(y.name));
    return {
      id: stage.id,
      name: stage === e ? "Matches" : stage.name,
      ...spanOf(w, stage, own),
      groups,
      matches: own.map((s) => item(w, s)),
    };
  });
  const teams = standings(w, list).map((t) => {
    const { rating, region, rank } = club(w, t.id, w.now);
    const last = list.findLast((s) => s.state?.games.length && s.teams.includes(t.id)); // not a walkover
    return { ...t, rating, region, rank, players: last ? lineup(last, last.teams.indexOf(t.id)).map((p) => person(w, { ...p, team: t.id })) : roster(w, t.id) };
  });
  players(w);
  const totals = tally(list.filter((s) => s.state));
  const most = Math.max(...totals.map((t) => t.rounds), 0);
  const stars = totals
    .filter((t) => t.rounds >= Math.max(40, most / 3))
    .map((t) => ({ ...person(w, t), ...perRound(t, w.tables.get(w.now).average), agents: pool(t) }))
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 5);
  return { ...head(w, e, list), field: field(w, e, list), stages, teams, stars };
}
